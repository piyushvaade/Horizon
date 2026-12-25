# Horizon — Phase 4A Revenue & Sales Validation Report

- **Business:** Shree Ganesh Polymers (ID=1)
- **Reporting Period:** 2025-12-03 to 2026-11-24
- **Source Sales Vouchers:** 264
- **Revenue Basis:** Sales vouchers excluding GST (accrual basis)
- **Sample Sources:** Sales SGP/2512/0012 (2025-12-03), Sales SGP/2512/0014 (2025-12-03), Sales SGP/2512/0019 (2025-12-03), Sales SGP/2512/0016 (2025-12-04), Sales SGP/2512/0022 (2025-12-04)

## 1. Headline Revenue & Stability Metrics

| Metric | Value (INR) | Formula / Basis |
| --- | ---: | --- |
| Total Revenue (Excl. GST) | 65,578,062.50 | `SUM(Sales.taxable_amount)` |
| Total GST on Sales | 11,804,051.34 | `SUM(Sales.total_gst_amount)` |
| Gross Invoiced Sales (Incl. GST) | 77,382,113.75 | `SUM(-Sales.gross_amount)` |
| Average Monthly Revenue (Excl. GST) | 5,464,838.54 | `Total Revenue / 12 months` |
| Highest Revenue Month | 2026-10 (6,150,140.50) | `MAX(monthly revenue)` |
| Lowest Revenue Month | 2026-06 (4,676,652.50) | `MIN(monthly revenue)` |
| Revenue Volatility (CV %) | 7.81% | `population_std_dev / mean * 100` |
| Monthly-to-Annual Reconciliation Delta | 0.00 | `Total Revenue - SUM(Monthly Revenue)` |
| Independent XML vs MySQL Match | Verified | Exact match across 264 Sales vouchers |

## 2. Monthly Revenue Series (`YYYY-MM`, Excl. GST)

| Month | Vouchers | Revenue Excl. GST | GST | Gross Invoiced Sales | MoM Growth % |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2025-12 | 22 | 5,259,502.50 | 946,710.46 | 6,206,212.95 | Baseline |
| 2026-01 | 22 | 5,380,049.00 | 968,408.82 | 6,348,457.82 | +2.29% |
| 2026-02 | 22 | 5,628,863.50 | 1,013,195.44 | 6,642,058.93 | +4.62% |
| 2026-03 | 22 | 6,099,116.00 | 1,097,840.88 | 7,196,956.88 | +8.35% |
| 2026-04 | 22 | 5,577,206.00 | 1,003,897.08 | 6,581,103.08 | -8.56% |
| 2026-05 | 22 | 5,327,640.00 | 958,975.22 | 6,286,615.20 | -4.47% |
| 2026-06 | 22 | 4,676,652.50 | 841,797.46 | 5,518,449.95 | -12.22% |
| 2026-07 | 22 | 4,751,200.00 | 855,216.02 | 5,606,416.00 | +1.59% |
| 2026-08 | 22 | 5,414,477.00 | 974,605.86 | 6,389,082.86 | +13.96% |
| 2026-09 | 22 | 5,636,097.50 | 1,014,497.56 | 6,650,595.05 | +4.09% |
| 2026-10 | 22 | 6,150,140.50 | 1,107,025.30 | 7,257,165.79 | +9.12% |
| 2026-11 | 22 | 5,677,118.00 | 1,021,881.24 | 6,698,999.24 | -7.69% |

## 3. Customer-Wise Revenue (Excl. GST)

- **Top-3 Customer Concentration:** 47.92%

| Customer | Vouchers | Revenue Excl. GST | Gross Invoiced | Share % |
| --- | ---: | ---: | ---: | ---: |
| Ashoka Auto Components Pvt Ltd | 36 | 14,427,015.50 | 17,023,878.29 | 22.00% |
| Deccan Engineering Works | 36 | 9,840,884.00 | 11,612,243.12 | 15.01% |
| Meridian Packaging LLP | 36 | 7,159,665.00 | 8,448,404.70 | 10.92% |
| Sunrise Agro Equipment | 24 | 5,199,196.00 | 6,135,051.28 | 7.93% |
| Bharat Rail Fabrication | 24 | 4,704,432.00 | 5,551,229.76 | 7.17% |
| Kaveri Pumps Pvt Ltd | 24 | 4,531,332.00 | 5,346,971.76 | 6.91% |
| Nordwind Appliances India | 24 | 3,923,040.00 | 4,629,187.20 | 5.98% |
| Vimal Electricals | 12 | 3,351,768.00 | 3,955,086.24 | 5.11% |
| Prakash Home Products | 12 | 3,310,640.00 | 3,906,555.20 | 5.05% |
| Indus Medical Devices | 12 | 3,294,162.00 | 3,887,111.16 | 5.02% |
| Orbit Toys Pvt Ltd | 12 | 3,260,438.00 | 3,847,316.84 | 4.97% |
| Sai Krupa Traders | 12 | 2,575,490.00 | 3,039,078.20 | 3.93% |

## 4. Product-Wise Revenue (Excl. GST)

- **Product Sum vs Total Sales Revenue Delta:** 0.00

| Product | Billed Qty | Revenue Excl. GST | Share % |
| --- | ---: | ---: | ---: |
| Switch housing (PC) | 774,885 Nos | 18,597,240.00 | 28.36% |
| Crate 20L (HDPE) | 89,971 Nos | 13,045,795.00 | 19.89% |
| Fan blade 300mm (ABS) | 208,926 Nos | 12,953,412.00 | 19.75% |
| Door trim clip (PP) | 1,446,691 Nos | 9,403,491.50 | 14.34% |
| Battery cover (PP) | 217,999 Nos | 8,283,962.00 | 12.63% |
| Medical tray (PP) | 183,009 Nos | 3,294,162.00 | 5.02% |

## 5. June & July 2026 Sales Decline Analysis

- **May 2026 Revenue:** 5,327,640.00
- **June 2026 Revenue:** 4,676,652.50 (Change vs May: -650,987.50, -12.22%)
- **July 2026 Revenue:** 4,751,200.00 (Change vs June: +74,547.50, +1.59%; vs May: -576,440.00, -10.82%)
- **Recovered Above May Baseline:** True (First recovery month: 2026-08)

### Customer Contribution (May vs June vs July)

| Customer | May 2026 | June 2026 | July 2026 | Jun-Jul Avg vs May |
| --- | ---: | ---: | ---: | ---: |
| Ashoka Auto Components Pvt Ltd | 1,238,946.00 | 1,008,286.50 | 1,035,377.00 | -217,114.25 (-17.52%) |
| Bharat Rail Fabrication | 400,464.00 | 300,456.00 | 343,512.00 | -78,480.00 (-19.60%) |
| Kaveri Pumps Pvt Ltd | 361,026.00 | 299,336.00 | 306,776.00 | -57,970.00 (-16.06%) |
| Vimal Electricals | 299,160.00 | 232,968.00 | 253,176.00 | -56,088.00 (-18.75%) |
| Meridian Packaging LLP | 557,525.00 | 500,540.00 | 502,860.00 | -55,825.00 (-10.01%) |
| Deccan Engineering Works | 759,002.00 | 731,552.00 | 694,042.00 | -46,205.00 (-6.09%) |
| Indus Medical Devices | 288,468.00 | 243,792.00 | 268,578.00 | -32,283.00 (-11.19%) |
| Sunrise Agro Equipment | 392,398.00 | 362,018.00 | 376,712.00 | -23,033.00 (-5.87%) |
| Nordwind Appliances India | 313,584.00 | 300,216.00 | 290,016.00 | -18,468.00 (-5.89%) |
| Prakash Home Products | 275,645.00 | 250,850.00 | 266,510.00 | -16,965.00 (-6.15%) |
| Orbit Toys Pvt Ltd | 248,862.00 | 247,988.00 | 232,826.00 | -8,455.00 (-3.40%) |
| Sai Krupa Traders | 192,560.00 | 198,650.00 | 180,815.00 | -2,827.50 (-1.47%) |

### Product Contribution (May vs June vs July)

| Product | May 2026 | June 2026 | July 2026 | Jun-Jul Avg vs May |
| --- | ---: | ---: | ---: | ---: |
| Door trim clip (PP) | 820,300.00 | 623,954.50 | 643,331.00 | -186,657.25 (-22.75%) |
| Switch housing (PC) | 1,511,376.00 | 1,303,800.00 | 1,349,424.00 | -184,764.00 (-12.22%) |
| Fan blade 300mm (ABS) | 1,014,258.00 | 922,746.00 | 914,810.00 | -95,480.00 (-9.41%) |
| Crate 20L (HDPE) | 1,025,730.00 | 950,040.00 | 950,185.00 | -75,617.50 (-7.37%) |
| Battery cover (PP) | 667,508.00 | 632,320.00 | 624,872.00 | -38,912.00 (-5.83%) |
| Medical tray (PP) | 288,468.00 | 243,792.00 | 268,578.00 | -32,283.00 (-11.19%) |

### Observed Financial Evidence

- Sales revenue (excl. GST) declined from INR 5,327,640.00 in 2026-05 to INR 4,676,652.50 in 2026-06 (-650,987.50, -12.22%).
- In 2026-07, revenue edged up to INR 4,751,200.00 (+74,547.50 / +1.59% vs 2026-06), remaining -576,440.00 (-10.82%) below 2026-05.
- Largest customer-level decline (Jun-Jul avg vs May): Ashoka Auto Components Pvt Ltd (-217,114.25).
- Largest product-level decline (Jun-Jul avg vs May): Door trim clip (PP) (-186,657.25).
- Revenue recovered above the 2026-05 baseline in 2026-08 (INR 5,414,477.00).

### Missing Evidence / Boundaries

- Tally XML accounting records do not contain operational root causes (e.g., machine downtime, raw-material delays, seasonal shutdowns, or order cancellations); qualitative causes cannot be confirmed from ledger data alone.
