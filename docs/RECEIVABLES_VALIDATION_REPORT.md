# Horizon — Phase 4B Customer Receivables & Concentration Report

- **Business:** Shree Ganesh Polymers (ID=1)
- **Cutoff Date:** 2026-11-29
- **Reconciles With Customer Ledgers:** True (delta=0.00)

## 1. Business Receivables Summary

| Metric | Value |
| --- | ---: |
| Total Customer Invoices (Incl. GST) | INR 77,382,113.75 |
| Total Allocated Customer Receipts | INR 66,804,640.36 |
| Total Unallocated Receipts / Advances | INR 0.00 |
| Total Business Receivables (Ledger) | INR 10,577,473.39 |
| Outstanding Invoices Count | 34 |
| Oldest Unpaid Invoice Age | 118 days |
| Weighted Average Payment Duration | 41.17 days |

## 2. Receivables Ageing Buckets (Invoice Age Basis)

| Bucket | Outstanding (INR) | Invoices | Share % |
| --- | ---: | ---: | ---: |
| 0–30 days | 6,451,075.34 | 21 | 60.99% |
| 31–60 days | 2,890,130.93 | 8 | 27.32% |
| 61–90 days | 501,511.80 | 2 | 4.74% |
| 90+ days | 734,755.32 | 3 | 6.95% |

## 3. Customer-Level Receivables & Collection Priority

| Customer | Open Inv / Total | Invoiced (Incl. GST) | Allocated Receipts | Outstanding (INR) | Oldest Age | Avg Pay Days | Priority |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Ashoka Auto Components Pvt Ltd | 5/36 | 17,023,878.29 | 14,468,718.68 | 2,555,159.61 | 43d | 42.90d | HIGH |
| Sunrise Agro Equipment | 8/24 | 6,135,051.28 | 4,028,482.24 | 2,106,569.04 | 114d | 49.79d | HIGH |
| Deccan Engineering Works | 5/36 | 11,612,243.12 | 9,826,773.32 | 1,785,469.80 | 48d | 45.93d | HIGH |
| Bharat Rail Fabrication | 4/24 | 5,551,229.76 | 4,570,649.76 | 980,580.00 | 118d | 47.15d | HIGH |
| Kaveri Pumps Pvt Ltd | 3/24 | 5,346,971.76 | 4,594,960.12 | 752,011.64 | 41d | 41.75d | MEDIUM |
| Meridian Packaging LLP | 3/36 | 8,448,404.70 | 7,768,966.60 | 679,438.10 | 26d | 35.83d | MEDIUM |
| Nordwind Appliances India | 2/24 | 4,629,187.20 | 4,246,074.24 | 383,112.96 | 20d | 35.04d | LOW |
| Orbit Toys Pvt Ltd | 1/12 | 3,847,316.84 | 3,484,919.96 | 362,396.88 | 26d | 46.28d | LOW |
| Vimal Electricals | 1/12 | 3,955,086.24 | 3,615,161.28 | 339,924.96 | 20d | 48.55d | LOW |
| Indus Medical Devices | 1/12 | 3,887,111.16 | 3,566,387.16 | 320,724.00 | 26d | 28.21d | LOW |
| Prakash Home Products | 1/12 | 3,906,555.20 | 3,594,468.80 | 312,086.40 | 20d | 35.96d | LOW |
| Sai Krupa Traders | 0/12 | 3,039,078.20 | 3,039,078.20 | 0.00 | N/A | 25.25d | LOW |

## 4. Top-3 Customer Concentration (Revenue Excl. GST)

- **Total Revenue (Excl. GST):** INR 65,578,062.50
- **Top-3 Combined Share:** 47.92%

| Rank | Customer | Revenue Excl. GST | Share % |
| ---: | --- | ---: | ---: |
| 1 | Ashoka Auto Components Pvt Ltd | 14,427,015.50 | 22.00% |
| 2 | Deccan Engineering Works | 9,840,884.00 | 15.01% |
| 3 | Meridian Packaging LLP | 7,159,665.00 | 10.92% |

## 5. Assumptions & Sources

- Invoice age and ageing buckets are computed as of dataset cutoff 2026-11-29.
- Tally XML records do not include contractual due dates or credit terms; ageing buckets reflect invoice age since invoice date rather than contractual lateness.
- Unallocated receipts (On Account, Advance, or unmatched Agst Ref) are preserved separately and never silently allocated using FIFO.
- **Sample Sources:** Sales SGP/2608/0188 (2026-08-03), Sales SGP/2608/0186 (2026-08-07), Sales SGP/2608/0187 (2026-08-17), Sales SGP/2609/0208 (2026-09-07), Sales SGP/2609/0209 (2026-09-21)
