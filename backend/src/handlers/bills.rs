use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
};
use chrono::{Months, Utc};
use serde_json::{Value, json};

use crate::{
    auth::AuthContext,
    error::AppError,
    models::{
        BillQuery, BillRow, CreateBill, UpdateBill, parse_month, validate_changes, validate_new,
    },
    state::AppState,
};

pub async fn list_bills(
    State(state): State<AppState>,
    auth: AuthContext,
    Query(query): Query<BillQuery>,
) -> Result<Json<Value>, AppError> {
    let today = Utc::now().date_naive();

    let status = match query.status.as_deref().map(str::trim) {
        None | Some("") | Some("all") => None,
        Some(s @ ("unpaid" | "paid" | "overdue")) => Some(s.to_string()),
        Some(_) => {
            return Err(AppError::validation(
                "status",
                "Status must be one of all, unpaid, paid or overdue",
            ));
        }
    };

    let category = query
        .category
        .as_deref()
        .map(str::trim)
        .filter(|c| !c.is_empty() && *c != "all")
        .map(str::to_string);

    let search = query
        .q
        .as_deref()
        .map(str::trim)
        .filter(|q| !q.is_empty())
        .map(str::to_string);

    let (month_start, month_end) =
        match query.month.as_deref().map(str::trim).filter(|m| !m.is_empty()) {
            Some(m) if m != "all" => {
                let start = parse_month(m)?;
                let end = start
                    .checked_add_months(Months::new(1))
                    .ok_or_else(|| AppError::validation("month", "Month is out of range"))?;
                (Some(start), Some(end))
            }
            _ => (None, None),
        };

    let order = match query.order.as_deref().map(str::trim) {
        Some("asc") => "ASC",
        Some("desc") | None | Some("") => "DESC",
        Some(_) => return Err(AppError::validation("order", "Order must be asc or desc")),
    };

    let order_by = match query.sort.as_deref().map(str::trim) {
        Some("amount") => format!("amount {order}, due_date ASC, id DESC"),
        Some("createdAt") | Some("created_at") => format!("created_at {order}, id {order}"),
        Some("title") => format!("lower(title) {order}, id ASC"),
        None | Some("") | Some("dueDate") | Some("due_date") => {
            format!("due_date {order}, id {order}")
        }
        Some(_) => {
            return Err(AppError::validation(
                "sort",
                "Sort must be one of dueDate, amount, createdAt or title",
            ));
        }
    };

    let sql = format!(
        "SELECT {cols} FROM bills WHERE org_id = $1 AND \
         ($2::text IS NULL \
            OR ($2 = 'paid' AND paid_at IS NOT NULL) \
            OR ($2 = 'unpaid' AND paid_at IS NULL) \
            OR ($2 = 'overdue' AND paid_at IS NULL AND due_date < $3)) \
         AND ($4::text IS NULL OR category = $4) \
         AND ($5::text IS NULL \
            OR title ILIKE '%' || $5 || '%' \
            OR vendor ILIKE '%' || $5 || '%' \
            OR category ILIKE '%' || $5 || '%' \
            OR notes ILIKE '%' || $5 || '%') \
         AND ($6::date IS NULL OR due_date >= $6) \
         AND ($7::date IS NULL OR due_date < $7) \
         ORDER BY {order_by}",
        cols = BillRow::COLUMNS
    );

    let client = state.pool.get().await?;
    let rows = client
        .query(
            &sql,
            &[
                &auth.org_id,
                &status,
                &today,
                &category,
                &search,
                &month_start,
                &month_end,
            ],
        )
        .await?;

    let bills: Vec<_> = rows
        .iter()
        .map(BillRow::from_row)
        .map(|row| row.into_bill(today))
        .collect();
    let total = (bills.iter().map(|b| b.amount).sum::<f64>() * 100.0).round() / 100.0;
    // Normalize negative zero so empty lists show "$0.00" instead of "-$0.00".
    let total = if total == 0.0 { 0.0 } else { total };

    Ok(Json(json!({
        "bills": bills,
        "count": bills.len(),
        "total": total,
    })))
}

pub async fn get_bill(
    State(state): State<AppState>,
    auth: AuthContext,
    Path(id): Path<i64>,
) -> Result<Json<crate::models::Bill>, AppError> {
    let today = Utc::now().date_naive();
    let client = state.pool.get().await?;
    let sql = format!(
        "SELECT {} FROM bills WHERE id = $1 AND org_id = $2",
        BillRow::COLUMNS
    );
    let row = client
        .query_opt(&sql, &[&id, &auth.org_id])
        .await?
        .ok_or_else(|| AppError::not_found("Bill not found"))?;
    Ok(Json(BillRow::from_row(&row).into_bill(today)))
}

pub async fn create_bill(
    State(state): State<AppState>,
    auth: AuthContext,
    Json(payload): Json<CreateBill>,
) -> Result<(StatusCode, Json<crate::models::Bill>), AppError> {
    let new = validate_new(payload)?;
    let client = state.pool.get().await?;
    let sql = format!(
        "INSERT INTO bills (org_id, title, vendor, amount, category, due_date, paid_at, notes) \
         VALUES ($1, $2, $3, $4::float8::numeric(12, 2), $5, $6, $7, $8) \
         RETURNING {}",
        BillRow::COLUMNS
    );
    let row = client
        .query_one(
            &sql,
            &[
                &auth.org_id,
                &new.title,
                &new.vendor,
                &new.amount,
                &new.category,
                &new.due_date,
                &new.paid_at,
                &new.notes,
            ],
        )
        .await?;
    let bill = BillRow::from_row(&row).into_bill(Utc::now().date_naive());
    Ok((StatusCode::CREATED, Json(bill)))
}

pub async fn update_bill(
    State(state): State<AppState>,
    auth: AuthContext,
    Path(id): Path<i64>,
    Json(payload): Json<UpdateBill>,
) -> Result<Json<crate::models::Bill>, AppError> {
    let changes = validate_changes(payload)?;
    let client = state.pool.get().await?;

    let select_sql = format!(
        "SELECT {} FROM bills WHERE id = $1 AND org_id = $2",
        BillRow::COLUMNS
    );
    let existing = client
        .query_opt(&select_sql, &[&id, &auth.org_id])
        .await?
        .map(|row| BillRow::from_row(&row))
        .ok_or_else(|| AppError::not_found("Bill not found"))?;

    let paid_at = match changes.paid {
        Some(true) => existing.paid_at.or_else(|| Some(Utc::now())),
        Some(false) => None,
        None => existing.paid_at,
    };

    let title = changes.title.unwrap_or(existing.title);
    let vendor = changes.vendor.unwrap_or(existing.vendor);
    let amount = changes.amount.unwrap_or(existing.amount);
    let category = changes.category.unwrap_or(existing.category);
    let due_date = changes.due_date.unwrap_or(existing.due_date);
    let notes = changes.notes.unwrap_or(existing.notes);

    let sql = format!(
        "UPDATE bills SET title = $3, vendor = $4, amount = $5::float8::numeric(12, 2), \
         category = $6, due_date = $7, paid_at = $8, notes = $9, updated_at = now() \
         WHERE id = $1 AND org_id = $2 RETURNING {}",
        BillRow::COLUMNS
    );
    let row = client
        .query_opt(
            &sql,
            &[
                &id,
                &auth.org_id,
                &title,
                &vendor,
                &amount,
                &category,
                &due_date,
                &paid_at,
                &notes,
            ],
        )
        .await?
        .ok_or_else(|| AppError::not_found("Bill not found"))?;
    Ok(Json(
        BillRow::from_row(&row).into_bill(Utc::now().date_naive()),
    ))
}

pub async fn delete_bill(
    State(state): State<AppState>,
    auth: AuthContext,
    Path(id): Path<i64>,
) -> Result<StatusCode, AppError> {
    let client = state.pool.get().await?;
    let deleted = client
        .execute(
            "DELETE FROM bills WHERE id = $1 AND org_id = $2",
            &[&id, &auth.org_id],
        )
        .await?;
    if deleted == 0 {
        return Err(AppError::not_found("Bill not found"));
    }
    Ok(StatusCode::NO_CONTENT)
}
