use chrono::{DateTime, Datelike, NaiveDate, Utc};
use serde::{Deserialize, Serialize};

pub const MAX_AMOUNT: f64 = 100_000_000.0;

/// Raw row as stored in pgrust (amount is cast to float8 in SQL).
#[derive(Debug, Clone)]
pub struct BillRow {
    pub id: i64,
    pub title: String,
    pub vendor: String,
    pub amount: f64,
    pub category: String,
    pub due_date: NaiveDate,
    pub paid_at: Option<DateTime<Utc>>,
    pub notes: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl BillRow {
    /// Column list for SELECT/RETURNING. `amount` is NUMERIC in storage and
    /// cast to double precision for straightforward wire decoding.
    pub const COLUMNS: &'static str = "id, title, vendor, amount::float8 AS amount, category, \
         due_date, paid_at, notes, created_at, updated_at";

    pub fn from_row(row: &tokio_postgres::Row) -> Self {
        Self {
            id: row.get("id"),
            title: row.get("title"),
            vendor: row.get("vendor"),
            amount: row.get("amount"),
            category: row.get("category"),
            due_date: row.get("due_date"),
            paid_at: row.get("paid_at"),
            notes: row.get("notes"),
            created_at: row.get("created_at"),
            updated_at: row.get("updated_at"),
        }
    }

    pub fn into_bill(self, today: NaiveDate) -> Bill {
        let status = if self.paid_at.is_some() {
            "paid"
        } else if self.due_date < today {
            "overdue"
        } else {
            "pending"
        };
        Bill {
            id: self.id,
            title: self.title,
            vendor: self.vendor,
            amount: self.amount,
            category: self.category,
            due_date: self.due_date,
            paid_at: self.paid_at,
            notes: self.notes,
            created_at: self.created_at,
            updated_at: self.updated_at,
            status: status.to_string(),
            days_until_due: (self.due_date - today).num_days(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Bill {
    pub id: i64,
    pub title: String,
    pub vendor: String,
    pub amount: f64,
    pub category: String,
    pub due_date: NaiveDate,
    pub paid_at: Option<DateTime<Utc>>,
    pub notes: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    /// Derived: "paid" | "overdue" | "pending".
    pub status: String,
    pub days_until_due: i64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateBill {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub vendor: String,
    pub amount: f64,
    #[serde(default)]
    pub category: String,
    #[serde(default)]
    pub due_date: String,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub paid: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateBill {
    pub title: Option<String>,
    pub vendor: Option<String>,
    pub amount: Option<f64>,
    pub category: Option<String>,
    pub due_date: Option<String>,
    pub notes: Option<String>,
    pub paid: Option<bool>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BillQuery {
    pub status: Option<String>,
    pub category: Option<String>,
    pub q: Option<String>,
    pub month: Option<String>,
    pub sort: Option<String>,
    pub order: Option<String>,
}

#[derive(Debug, Clone)]
pub struct NewBill {
    pub title: String,
    pub vendor: String,
    pub amount: f64,
    pub category: String,
    pub due_date: NaiveDate,
    pub notes: String,
    pub paid_at: Option<DateTime<Utc>>,
}

/// Normalized, validated fields for an update. `None` means "leave unchanged".
#[derive(Debug, Clone, Default)]
pub struct BillChanges {
    pub title: Option<String>,
    pub vendor: Option<String>,
    pub amount: Option<f64>,
    pub category: Option<String>,
    pub due_date: Option<NaiveDate>,
    pub notes: Option<String>,
    pub paid: Option<bool>,
}

pub fn clean_text(
    field: &'static str,
    label: &str,
    value: &str,
    max_len: usize,
    required: bool,
) -> Result<String, crate::error::AppError> {
    let cleaned = value.trim().to_string();
    if required && cleaned.is_empty() {
        return Err(crate::error::AppError::validation(
            field,
            format!("{label} is required"),
        ));
    }
    if cleaned.chars().count() > max_len {
        return Err(crate::error::AppError::validation(
            field,
            format!("{label} must be at most {max_len} characters"),
        ));
    }
    Ok(cleaned)
}

pub fn clean_optional_text(
    field: &'static str,
    label: &str,
    value: Option<String>,
    max_len: usize,
) -> Result<Option<String>, crate::error::AppError> {
    match value {
        None => Ok(None),
        Some(v) => Ok(Some(clean_text(field, label, &v, max_len, false)?)),
    }
}

pub fn clean_amount(amount: f64) -> Result<f64, crate::error::AppError> {
    if !amount.is_finite() {
        return Err(crate::error::AppError::validation(
            "amount",
            "Amount must be a valid number",
        ));
    }
    if amount <= 0.0 {
        return Err(crate::error::AppError::validation(
            "amount",
            "Amount must be greater than 0",
        ));
    }
    if amount > MAX_AMOUNT {
        return Err(crate::error::AppError::validation(
            "amount",
            "Amount is too large",
        ));
    }
    Ok((amount * 100.0).round() / 100.0)
}

pub fn parse_date(
    field: &'static str,
    label: &str,
    value: &str,
) -> Result<NaiveDate, crate::error::AppError> {
    NaiveDate::parse_from_str(value.trim(), "%Y-%m-%d").map_err(|_| {
        crate::error::AppError::validation(field, format!("{label} must be a date (YYYY-MM-DD)"))
    })
}

pub fn parse_month(value: &str) -> Result<NaiveDate, crate::error::AppError> {
    let first = format!("{}-01", value.trim());
    NaiveDate::parse_from_str(&first, "%Y-%m-%d").map_err(|_| {
        crate::error::AppError::validation("month", "Month must use the format YYYY-MM")
    })
}

pub fn month_key(date: NaiveDate) -> String {
    format!("{:04}-{:02}", date.year(), date.month())
}

pub fn validate_new(bill: CreateBill) -> Result<NewBill, crate::error::AppError> {
    let title = clean_text("title", "Title", &bill.title, 120, true)?;
    let vendor = clean_text("vendor", "Vendor", &bill.vendor, 120, false)?;
    let amount = clean_amount(bill.amount)?;
    let category_raw = clean_text("category", "Category", &bill.category, 60, false)?;
    let category = if category_raw.is_empty() {
        "Other".to_string()
    } else {
        category_raw
    };
    let due_date = parse_date("dueDate", "Due date", &bill.due_date)?;
    let notes = clean_text("notes", "Notes", &bill.notes, 2000, false)?;

    Ok(NewBill {
        title,
        vendor,
        amount,
        category,
        due_date,
        notes,
        paid_at: bill.paid.then(Utc::now),
    })
}

pub fn validate_changes(changes: UpdateBill) -> Result<BillChanges, crate::error::AppError> {
    let title = match changes.title {
        Some(v) => Some(clean_text("title", "Title", &v, 120, true)?),
        None => None,
    };
    let vendor = clean_optional_text("vendor", "Vendor", changes.vendor, 120)?;
    let amount = match changes.amount {
        Some(v) => Some(clean_amount(v)?),
        None => None,
    };
    let category = match changes.category {
        Some(v) => {
            let cleaned = clean_text("category", "Category", &v, 60, true)?;
            Some(cleaned)
        }
        None => None,
    };
    let due_date = match changes.due_date {
        Some(v) => Some(parse_date("dueDate", "Due date", &v)?),
        None => None,
    };
    let notes = clean_optional_text("notes", "Notes", changes.notes, 2000)?;

    Ok(BillChanges {
        title,
        vendor,
        amount,
        category,
        due_date,
        notes,
        paid: changes.paid,
    })
}
