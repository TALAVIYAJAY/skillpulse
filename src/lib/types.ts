export type SupportedLanguage = "javascript" | "typescript" | "python";

export interface AuthUser {
  email: string;
  name: string;
}

export interface UserHistory {
  attempt_count: number;
  attempted_problem_ids: string[];
}

export interface TestCase {
  name: string;
  args: unknown[];
  expected: unknown;
}

export interface TestResult {
  name: string;
  passed: boolean;
  actual?: unknown;
  expected?: unknown;
  error?: string;
}

export interface ProblemPayload {
  id: string;
  title: string;
  track: string;
  difficulty: string;
  estimated_minutes: number;
  function_name: string;
  python_function_name?: string;
  description: string;
  constraints: string[];
  starter_code: string;
  locked_headers?: Record<SupportedLanguage, string>;
  locked_footers?: Record<SupportedLanguage, string>;
  editable_starters?: Record<SupportedLanguage, string>;
  starter_codes?: Record<SupportedLanguage, string>;
  public_tests: TestCase[];
  hidden_tests: TestCase[];
  hidden_test_count: number;
  concepts: string[];
}

export interface AttentionCues {
  tab_switches: number;
  large_paste_count: number;
  max_paste_chars: number;
  offscreen_gaze_sec: number;
  second_face_events: number;
  head_turn_spikes: number;
  camera_enabled: boolean;
  duration_sec: number;
  irregularity_log?: string[];
}

export interface TimelineEvent {
  t: number;
  event:
    | "session_started"
    | "snapshot"
    | "paste_burst"
    | "tab_switch"
    | "off_screen_gaze"
    | "second_face"
    | "test_failed"
    | "test_passed";
  note?: string;
  code?: string;
}

export interface DefenseQuestion {
  id: string;
  type?: "single_mcq" | "multi_mcq" | "text";
  concept: string;
  time_limit_sec?: number;
  line_start: number;
  line_end: number;
  question: string;
  options?: string[];
  what_to_listen_for?: string;
}

export interface DefensePlan {
  source: string;
  model: string;
  questions: DefenseQuestion[];
}

export interface ConceptCheck {
  concept: string;
  status: "verified" | "needs_clarity" | "unverified";
  score: number;
}

export interface QAEntry {
  question_id?: string;
  concept: string;
  question: string;
  answer: string;
  status: "verified" | "needs_clarity" | "unverified";
  score: number;
  feedback: string;
  follow_up?: string;
}

export interface TrustCard {
  verdict?: "PASS" | "FAIL" | string;
  verdict_reason?: string;
  min_pass_score?: number;
  cheating_flagged?: boolean;
  criteria?: Array<{
    name: string;
    passed: boolean;
    detail: string;
  }>;
  integrity_review?: {
    source: string;
    model?: string;
    cheating_detected: boolean;
    risk: "low" | "moderate" | "high" | string;
    summary: string;
  };
  total_score: number;
  level: "Strong Evidence" | "Follow-Up Recommended" | "Needs Review" | string;
  level_code: "strong" | "followup" | "review" | string;
  breakdown: {
    correctness: number;
    correctness_max: number;
    defense_mastery: number;
    defense_max: number;
    session_signals: number;
    signals_max: number;
  };
  reasons: string[];
}

export interface SessionRecord {
  id: string;
  candidate_label: string;
  user_email?: string;
  attempt_number?: number;
  problem_id: string;
  problem_title: string;
  track: string;
  language: string;
  code: string;
  public_passed: number;
  public_total: number;
  hidden_passed: number;
  hidden_total: number;
  cues: AttentionCues;
  timeline: TimelineEvent[];
  defense_plan: DefensePlan;
  qa_transcript: QAEntry[];
  concept_checks: ConceptCheck[];
  trust_card: TrustCard;
  is_demo?: boolean;
  created_at: string;
  updated_at?: string;
}
