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

export type Insight = {
  habit_id: string;
  name: string;
  with_habit: number;
  without_habit: number;
  diff: number;
  n_with: number;
  n_without: number;
};

export type DayMood = { day: string; score: number | null };

export type InsightsResponse = {
  insights: Insight[];
  days: DayMood[];
  logs: Record<string, string[]>;
};
