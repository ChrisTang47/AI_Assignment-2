# Building Images Database Schema

Generated: 2025/11/27 上午6:54:04

## Tables Overview

### images

**Records:** 8,593

| Column | Type | Constraints |
|--------|------|-------------|
| id | INTEGER/REAL | PRIMARY KEY |
| src | TEXT | - |
| alt | TEXT | - |
| localPath | TEXT | - |
| file_size | INTEGER/REAL | - |
| file_hash | TEXT | - |
| quality_score | INTEGER/REAL | - |
| is_duplicate | INTEGER/REAL | - |
| duplicate_of | TEXT | - |
| validation_status | TEXT | - |
| last_cleaned | TEXT | - |
| ai_is_building | INTEGER/REAL | - |
| ai_confidence | INTEGER/REAL | - |
| ai_predicted_style | TEXT | - |
| ai_style_confidence | INTEGER/REAL | - |
| ai_top_prediction | TEXT | - |
| ai_processing_time | INTEGER/REAL | - |
| ai_rejection_reason | TEXT | - |

