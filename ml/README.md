# MoodHabit ML service

FastAPI service behind [MoodHabit](https://github.com/sabiqa118/Habit-Tracker-Sentiment-Analysis),
deployed on Google Cloud Run (see `docs/DEPLOY.md` in the repo root).

- `POST /analyze`: RoBERTa sentiment, DistilRoBERTa emotions, VADER baseline, safety flag
- `POST /insights`: habit vs mood differences with Bonferroni-corrected bootstrap intervals
- `GET /health`: open; the other routes need the `X-API-Key` header when `ML_API_KEY` is set
