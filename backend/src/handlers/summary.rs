use axum::{
    Json,
    extract::{Query, State},
};
use chrono::{Datelike, Months, NaiveDate, Utc};
use serde::Deserialize;

use crate::{
    auth::AuthContext,
    error::AppError,
    models::{Bill, BillRow, month_key, parse_month},
    state::AppState,
};

#[derive(Debug, Deserialize)]
pub struct SummaryQuery {
    pub month: Option<String>,
}

/// Returns aggregate numbers for the dashboard in a handful of small queries.
/// Monthly aggregation is done in Rust so it stays portable across pgrust builds.
pub async fn get_summary(
    State(state): State<AppState>,
    auth: AuthContext,
    Query(query): Query<SummaryQuery>,
) -> Result<Json<serde_json::Value>, AppError> {
    let today = Utc::now().date_naive();
    let selected_start = match query
        .month
        .as_deref()
        .map(str::trim)
        .filter(|m| !m.is_empty())
    {
        Some(m) if m != "all" => parse_month(m)?,
        _ => start_of_month(today),
    };
    let selected_end = selected_start
        .checked_add_months(Months::new(1))
        .ok_or_else(|| AppError::validation("month", "Month is out of range"))?;
    let first_month = selected_start
        .checked_sub_months(Months::new(5))
        .ok_or_else(|| AppError::validation("month", "Month is out of range"))?;

    let org_id = auth.org_id;
    let client = state.pool.get().await?;

    // 1. Totals for the selected month (bills whose due date falls in it).
    let month_totals = client
        .query_one(
            "SELECT COUNT(*)::bigint AS count,
                    COALESCE(SUM(amount), 0)::float8 AS total,
                    COALESCE(SUM(CASE WHEN paid_at IS NOT NULL THEN amount ELSE 0 END), 0)::float8 AS paid,
                    COUNT(*) FILTER (WHERE paid_at IS NOT NULL)::bigint AS paid_count
             FROM bills
             WHERE org_id = $1 AND due_date >= $2 AND due_date < $3",
            &[&org_id, &selected_start, &selected_end],
        )
        .await?;
    let count: i64 = month_totals.get("count");
    let total: f64 = month_totals.get("total");
    let paid: f64 = month_totals.get("paid");
    let paid_count: i64 = month_totals.get("paid_count");

    // 2. All-time overdue (unpaid and past due).
    let overdue_row = client
        .query_one(
            "SELECT COUNT(*)::bigint AS count, COALESCE(SUM(amount), 0)::float8 AS total
             FROM bills
             WHERE org_id = $1 AND paid_at IS NULL AND due_date < $2",
            &[&org_id, &today],
        )
        .await?;
    let overdue_count: i64 = overdue_row.get("count");
    let overdue_total: f64 = overdue_row.get("total");

    // 3. Category breakdown for the selected month.
    let category_rows = client
        .query(
            "SELECT category,
                    COUNT(*)::bigint AS count,
                    COALESCE(SUM(amount), 0)::float8 AS total,
                    COALESCE(SUM(CASE WHEN paid_at IS NOT NULL THEN amount ELSE 0 END), 0)::float8 AS paid
             FROM bills
             WHERE org_id = $1 AND due_date >= $2 AND due_date < $3
             GROUP BY category
             ORDER BY total DESC, category ASC",
            &[&org_id, &selected_start, &selected_end],
        )
        .await?;

    struct CategorySummary {
        category: String,
        total: f64,
        paid: f64,
        count: i64,
    }
    let by_category: Vec<CategorySummary> = category_rows
        .iter()
        .map(|row| CategorySummary {
            category: row.get("category"),
            total: row.get("total"),
            paid: row.get("paid"),
            count: row.get("count"),
        })
        .collect();

    // 4. Six-month trend ending at the selected month, bucketed in Rust.
    struct MonthBucket {
        month: String,
        label: String,
        total: f64,
        paid: f64,
        count: i64,
    }
    let mut monthly: Vec<MonthBucket> = Vec::with_capacity(6);
    for index in 0..6u32 {
        let start = first_month
            .checked_add_months(Months::new(index))
            .ok_or_else(|| AppError::Internal("failed to build month buckets".into()))?;
        monthly.push(MonthBucket {
            month: month_key(start),
            label: format!("{} {}", month_abbrev(start.month()), start.year()),
            total: 0.0,
            paid: 0.0,
            count: 0,
        });
    }
    let trend_rows = client
        .query(
            "SELECT due_date, amount::float8 AS amount, paid_at
             FROM bills
             WHERE org_id = $1 AND due_date >= $2 AND due_date < $3",
            &[&org_id, &first_month, &selected_end],
        )
        .await?;
    for row in &trend_rows {
        let due_date: NaiveDate = row.get("due_date");
        let amount: f64 = row.get("amount");
        let paid_at: Option<chrono::DateTime<Utc>> = row.get("paid_at");
        let key = month_key(due_date);
        if let Some(bucket) = monthly.iter_mut().find(|bucket| bucket.month == key) {
            bucket.total += amount;
            if paid_at.is_some() {
                bucket.paid += amount;
            }
            bucket.count += 1;
        }
    }

    // 5. Upcoming unpaid bills from today forward.
    let upcoming_sql = format!(
        "SELECT {} FROM bills
         WHERE org_id = $1 AND paid_at IS NULL AND due_date >= $2
         ORDER BY due_date ASC, id ASC
         LIMIT 6",
        BillRow::COLUMNS
    );
    let upcoming_rows = client
        .query(&upcoming_sql, &[&org_id, &today])
        .await?;
    let upcoming: Vec<Bill> = upcoming_rows
        .iter()
        .map(BillRow::from_row)
        .map(|row| row.into_bill(today))
        .collect();

    let round = |value: f64| {
        let rounded = (value * 100.0).round() / 100.0;
        if rounded == 0.0 { 0.0 } else { rounded }
    };
    let outstanding = round(total - paid);

    Ok(Json(serde_json::json!({
        "month": month_key(selected_start),
        "today": today,
        "totals": {
            "total": round(total),
            "paid": round(paid),
            "outstanding": outstanding,
            "count": count,
            "paidCount": paid_count,
            "unpaidCount": (count - paid_count).max(0),
        },
        "overdue": {
            "total": round(overdue_total),
            "count": overdue_count,
        },
        "byCategory": by_category.iter().map(|c| serde_json::json!({
            "category": c.category,
            "total": round(c.total),
            "paid": round(c.paid),
            "outstanding": round(c.total - c.paid),
            "count": c.count,
        })).collect::<Vec<_>>(),
        "monthly": monthly.iter().map(|m| serde_json::json!({
            "month": m.month,
            "label": m.label,
            "total": round(m.total),
            "paid": round(m.paid),
            "unpaid": round(m.total - m.paid),
            "count": m.count,
        })).collect::<Vec<_>>(),
        "upcoming": upcoming,
    })))
}

fn start_of_month(date: NaiveDate) -> NaiveDate {
    NaiveDate::from_ymd_opt(date.year(), date.month(), 1).unwrap_or(date)
}

fn month_abbrev(month: u32) -> &'static str {
    match month {
        1 => "Jan",
        2 => "Feb",
        3 => "Mar",
        4 => "Apr",
        5 => "May",
        6 => "Jun",
        7 => "Jul",
        8 => "Aug",
        9 => "Sep",
        10 => "Oct",
        11 => "Nov",
        12 => "Dec",
        _ => "",
    }
}
