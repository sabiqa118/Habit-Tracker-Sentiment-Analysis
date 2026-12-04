---
title: MoodHabit ML
colorFrom: indigo
colorTo: green
sdk: docker
app_port: 8000
pinned: false
short_description: Sentiment, emotions and habit statistics for MoodHabit
---

# MoodHabit ML service

FastAPI service behind [MoodHabit](https://github.com/sabiqa118/Habit-Tracker-Sentiment-Analysis).
This folder is deployed as a Hugging Face Docker Space; the block above is the Space's config.

- `POST /analyze`: RoBERTa sentiment, DistilRoBERTa emotions, VADER baseline, safety flag
- `POST /insights`: habit vs mood differences with Bonferroni-corrected bootstrap intervals
- `GET /health`: open; the other routes need the `X-API-Key` header when `ML_API_KEY` is set
