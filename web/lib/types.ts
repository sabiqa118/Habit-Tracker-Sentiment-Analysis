export type Habit = { id: string; name: string; done_today: boolean; streak: number };

export type Entry = {
  id: string;
  day: string;
  body: string;
  sentiment_label: string | null;
  sentiment_score: number | null;
  top_emotion: string | null;
  needs_support: boolean;
  created_at: string;
};

export type Comparison = {
  diff: number;
  ci_low: number | null;   // null when the ML service is down and ranges aren't available
  ci_high: number | null;
  with_mean: number;
  without_mean: number;
  n_with: number;
  n_without: number;
  confident: boolean | null;
};

export type EmotionShift = { emotion: string; diff: number };

export type Insight = {
  habit_id: string;
  name: string;
  same_day: Comparison | null;
  next_day: Comparison | null;
  emotion_shifts: EmotionShift[];
};

export type DayMood = { day: string; score: number | null };

export type InsightsResponse = {
  insights: Insight[];
  days: DayMood[];
  logs: Record<string, string[]>;
  ranges: boolean;
};
