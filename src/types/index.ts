export interface User {
  id: number;
  username: string;
  email: string;
  level: number;
  xp: number;
  coins: number;
  streak: number;
  role: 'user' | 'admin';
  is_active: number;
  last_activity: string | null;
  created_at: string;
}

export interface AdminDashboardData {
  generatedAt: string;
  kpis: {
    totalUsers: number;
    onlineUsers: number;
    activeUsersToday: number;
    totalActiveLearningSeconds: number;
    totalMissionCompletions: number;
    totalFlagsCaptured: number;
  };
  dataAvailability: {
    activeLearningTime: boolean;
    missionAverageTime: boolean;
  };
  activityTrend: Array<{
    date: string;
    activeUsers: number;
    events: number;
  }>;
  learningPerformance: {
    averagePreTestScore: number | null;
    averagePostTestScore: number | null;
    averageImprovement: number | null;
  };
  missionPerformance: Array<{
    missionId: number;
    mission: string;
    completionRate: number;
    averageTimeMinutes: number | null;
    hintUsage: number;
  }>;
  recentActivity: Array<{
    id: string;
    eventType: 'LOGIN' | 'LOGOUT' | 'MISSION_STARTED' | 'MISSION_COMPLETED' | 'QUESTION_ANSWERED' | 'FLAG_CAPTURED' | 'HINT_USED' | 'PRETEST_COMPLETED' | 'POSTTEST_COMPLETED' | 'PACKET_TRACER_DOWNLOADED' | 'ACCOUNT_ENABLED' | 'ACCOUNT_DISABLED' | 'ROLE_CHANGED' | 'XP_ADJUSTED' | 'PASSWORD_RESET_REQUESTED' | 'PASSWORD_RESET_COMPLETED' | 'PROGRESS_RESET'
      | 'PACKET_TRACER_UPLOADED' | 'PACKET_TRACER_REPLACED' | 'PACKET_TRACER_REMOVED' | 'ADMIN_USER_UPDATED' | 'ADMIN_MISSION_CREATED' | 'ADMIN_MISSION_UPDATED' | 'ADMIN_MISSION_DELETED' | 'ADMIN_FILE_UPLOADED'
      | 'FLAG_OTHER_VARIANT_SUBMITTED' | 'COMPETITION_DISQUALIFIED' | 'COMPETITION_DISQUALIFICATION_REVOKED' | 'ADMIN_VARIANT_CREATED' | 'ADMIN_VARIANT_UPDATED' | 'ADMIN_VARIANT_DELETED'
      | 'MODULE_PRETEST_COMPLETED' | 'MODULE_POSTTEST_COMPLETED';
    username: string;
    mission: string | null;
    assessmentType: string | null;
    createdAt: string;
  }>;
}

export interface AdminUserListItem {
  id: number;
  username: string;
  email: string;
  role: 'user' | 'admin';
  level: number;
  xp: number;
  completedMissions: number;
  learningTime: number;
  lastActive: string | null;
  isActive: number;
}

export interface AdminUsersResponse {
  users: AdminUserListItem[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface AdminUserDetailData {
  user: User & {
    flagsCaptured: number;
    completedMissions: number;
    totalLearningTime: number;
    learningTimeThisWeek: number;
    averageSessionTime: number;
  };
  assessment: { preTest: number | null; postTest: number | null; improvement: number | null };
  categoryProgress: Array<{ category: string; total: number; completed: number }>;
  missionHistory: Array<{
    missionId: number; title: string; category: string; status: MissionStatus;
    score: number; xpEarned: number; completedAt: string | null;
  }>;
  flagHistory: Array<{ missionId: number; title: string; capturedAt: string; xpEarned: number }>;
  hintUsage: Array<{
    hintId: number; hintOrder: number; xpPenalty: number; missionId: number; mission: string; usedAt: string;
  }>;
  recentActivity: Array<{
    id: number; eventType: string; entityType: string | null; entityId: number | null;
    metadata: Record<string, string | number | boolean | null> | null; createdAt: string;
  }>;
}

export type AdminMissionStatus = 'draft' | 'published' | 'archived';
export type AdminMissionDifficulty = 'easy' | 'medium' | 'hard';
export type AdminMissionTaskType = 'scenario' | 'diagram' | 'lab' | 'investigation' | 'questions' | 'flag';

export interface AdminMission {
  id: number;
  missionNumber: number;
  title: string;
  slug: string;
  description: string;
  scenario: string;
  category: string;
  difficulty: AdminMissionDifficulty;
  estimatedMinutes: number;
  xpReward: number;
  coinReward: number;
  flag: string;
  status: AdminMissionStatus;
  orderIndex: number;
  learningPathId: number | null;
  packetTracerFile: string;
  createdAt: string;
  updatedAt: string;
  taskCount?: number;
}

export interface AdminMissionTask {
  id: number;
  missionId: number;
  taskType: AdminMissionTaskType;
  title: string;
  content: string;
  orderIndex: number;
  isEnabled: number;
}

export interface AdminMissionsResponse {
  missions: AdminMission[];
  filters: { categories: string[] };
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface AdminPacketTracerLab {
  id: number | null;
  missionId: number;
  missionNumber: number;
  missionTitle: string;
  missionStatus: AdminMissionStatus;
  filename: string | null;
  legacyFilename: string;
  mimeType: string | null;
  fileSize: number | null;
  uploadedAt: string | null;
  updatedAt: string | null;
  isManaged: boolean;
}

export interface AdminPacketTracerLabsResponse {
  labs: AdminPacketTracerLab[];
  maxFileSize: number;
  allowedExtensions: string[];
}

export interface AdminLearningPathMission {
  id: number;
  missionNumber: number;
  title: string;
  status: AdminMissionStatus;
  stageId: number;
  pathOrderIndex: number;
}

export interface AdminLearningPathStage {
  id: number;
  learningPathId: number;
  name: string;
  description: string;
  icon: 'Network' | 'Terminal' | 'Route' | 'AlertTriangle';
  accent: string;
  orderIndex: number;
  prerequisiteStageId: number | null;
  missions: AdminLearningPathMission[];
}

export interface AdminLearningPath {
  id: number;
  name: string;
  slug: string;
  description: string;
  status: 'draft' | 'published';
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
  stages: AdminLearningPathStage[];
}

export interface AdminLearningPathsResponse {
  paths: AdminLearningPath[];
  unassignedMissions: Array<{ id: number; missionNumber: number; title: string; status: AdminMissionStatus }>;
}

export interface UserLearningPathStage extends Omit<AdminLearningPathStage, 'learningPathId' | 'missions'> {
  prerequisiteMet: boolean;
  missions: Mission[];
}

export interface UserLearningPath {
  id: number;
  name: string;
  slug: string;
  description: string;
  orderIndex: number;
  stages: UserLearningPathStage[];
}

export interface AdminAchievement {
  id: number;
  slug: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  conditionType: string;
  conditionValue: number;
  isActive: number;
  unlockedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAssessment {
  id: number;
  title: string;
  slug: string;
  assessmentType: 'pretest' | 'posttest';
  description: string;
  isActive: number;
  questionCount: number;
  resultCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAssessmentQuestion {
  id: number;
  category: 'IP Addressing' | 'Subnetting' | 'VLAN' | 'Routing' | 'Troubleshooting';
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  explanation: string;
  orderIndex: number;
}

export interface AdminAssessmentResult {
  id: number;
  username: string;
  assessmentType: 'pretest' | 'posttest';
  assessmentTitle: string;
  percentage: number;
  totalQuestions: number;
  correctAnswers: number;
  completedAt: string;
}

export interface AdminAssessmentMetrics {
  averagePreTest: number | null;
  averagePostTest: number | null;
  averageImprovement: number | null;
  numberOfParticipants: number;
  pairedParticipants: number;
}

export interface AdminAnalyticsPoint {
  date?: string;
  label?: string;
  value: number;
}

export interface AdminMissionPerformance {
  missionId: number;
  title: string;
  category: string;
  attempts: number;
  completed: number;
  completionRate: number;
  averageTimeMinutes: number | null;
  hintUsageRate: number;
  averageScore: number;
  questionFailureRate: number;
  difficultyScore: number;
}

export interface AdminAnalyticsData {
  generatedAt: string;
  periodDays: number;
  metrics: {
    averagePreTestScore: number | null;
    averagePostTestScore: number | null;
    averageImprovement: number | null;
    missionCompletionRate: number;
    averageActiveLearningSeconds: number;
    averageMissionCompletionMinutes: number | null;
    hintUsageRate: number;
    assessmentParticipants: number;
    pairedParticipants: number;
  };
  activeUsers30Days: Array<{ date: string; value: number }>;
  activeLearningTime30Days: Array<{ date: string; value: number }>;
  completionByCategory: Array<{ category: string; attempts: number; completed: number; completionRate: number }>;
  assessmentComparison: Array<{ label: string; value: number | null }>;
  hintUsageByMission: Array<{ missionId: number; label: string; value: number }>;
  progressDistribution: Array<{ label: string; value: number }>;
  missionPerformance: AdminMissionPerformance[];
  mostDifficultMissions: AdminMissionPerformance[];
  failedQuestions: Array<{ id: number; question: string; mission: string; attempts: number; failures: number; failureRate: number }>;
  definitions: Record<string, string>;
}

export interface AdminReportFilters {
  from: string | null;
  to: string | null;
  userId: number | null;
  missionId: number | null;
  category: string | null;
}

export interface AdminReportsData {
  filters: AdminReportFilters;
  summary: { learners: number; missionCompletionRate: number; assessmentSubmissions: number; activeLearningSeconds: number; hintsUsed: number };
  userProgress: Array<{ userId: number; username: string; missionsTouched: number; missionsStarted: number; missionsCompleted: number; completionRate: number }>;
  missionPerformance: Array<{ missionId: number; title: string; category: string; learners: number; started: number; completed: number; completionRate: number }>;
  assessmentPerformance: Array<{ assessmentType: 'pretest' | 'posttest'; submissions: number; participants: number; averageScore: number; minimumScore: number; maximumScore: number }>;
  activeLearningTime: Array<{ userId: number; username: string; activeSeconds: number; sessions: number; averageSessionSeconds: number }>;
  hintUsage: Array<{ missionId: number; title: string; category: string; hintsUsed: number; learners: number }>;
  definitions: Record<string, string>;
}

export interface AdminReportOptions {
  users: Array<{ id: number; username: string }>;
  missions: Array<{ id: number; title: string; category: string }>;
  categories: string[];
  eventTypes: string[];
}

export interface AdminActivityLog {
  id: number;
  time: string;
  userId: number | null;
  username: string | null;
  eventType: string;
  entityType: string | null;
  entityId: number | null;
  entity: string | null;
  details: Record<string, string | number | boolean> | null;
}

export interface AdminActivityResponse {
  logs: AdminActivityLog[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export type MissionDifficulty = 'Easy' | 'Medium' | 'Hard';
export type MissionCategory = 'Network Fundamentals' | 'Fundamental' | 'IP Addressing' | 'Subnetting' | 'Switching' | 'VLAN' | 'Default Gateway' | 'Routing' | 'Troubleshooting' | 'Security';
export type MissionStatus = 'locked' | 'unlocked' | 'in_progress' | 'completed';

export interface TopologyNode {
  id: string;
  name: string;
  type: 'router' | 'switch' | 'pc' | 'server' | 'cloud';
  ip: string;
  status: 'online' | 'error' | 'warning' | 'unknown';
  x: number;
  y: number;
  issue?: string;
}

export interface TopologyLink {
  from: string;
  to: string;
  status: 'normal' | 'down' | 'warning';
  label?: string;
}

export interface NetworkTopologyData {
  nodes: TopologyNode[];
  links: TopologyLink[];
}

export interface Mission {
  id: number;
  mission_number?: number;
  title: string;
  description: string;
  difficulty: MissionDifficulty;
  xp_reward: number;
  category: MissionCategory;
  stage: number;
  stage_name: string;
  estimated_time: string;
  packet_tracer_file: string;
  lab_file_size?: number | null;
  lab_uploaded_at?: string | null;
  order_index: number;
  incident_id: string;
  department: string;
  reported_time: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  scenario_text: string;
  topology_json: string;
  checklists_json: string;
  topology?: NetworkTopologyData;
  checklists?: string[];
  status: MissionStatus;
  score: number;
  xp_earned: number;
  completionPercentage: number;
  completed_at?: string | null;
  totalQuestions?: number;
  answeredCount?: number;
}

export interface MissionTask {
  id: number;
  mission_id: number;
  task_type: 'scenario' | 'diagram' | 'lab' | 'investigation' | 'questions' | 'flag';
  title: string;
  content: string;
  order_index: number;
  is_enabled?: number;
}

export interface Question {
  id: number;
  mission_id: number;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer?: string;
  root_cause?: string | null;
  explanation?: string | null;
  selected_answer?: string | null;
  is_correct?: number | null;
}

export interface Hint {
  id: number;
  hint_order: number;
  xp_penalty: number;
  hint_text: string | null;
  is_unlocked: number;
}

export interface Achievement {
  id: number;
  slug: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  condition_type?: string;
  condition_value?: number;
  is_active?: number;
  is_unlocked: number;
  unlocked_at?: string | null;
}

export interface LeaderboardUser {
  rank: number;
  id: number;
  username: string;
  level: number;
  xp: number;
  flags: number;
  completedMissions: number;
  isCurrentUser: boolean;
}

export interface CompetitionMission {
  id: number;
  missionNumber: number;
  title: string;
  description: string;
  difficulty: string;
  estimatedMinutes: number;
  packetTracerFile: string;
  scenarioText?: string;
  category?: string;
  orderIndex?: number;
  scoreValue?: number;
  /** Active variants for this mission; rooms need at least 2 (api-contract 10A). */
  activeVariantCount?: number;
}

/** Room-assigned mission variant, public fields only (api-contract 10A.2). Never contains a flag or hash. */
export interface CompetitionMissionVariant {
  id: number;
  name: string;
  description: string;
  scenarioText: string;
  topology: unknown;
  checklists: unknown[];
  hasLabFile: boolean;
  /** True when sibling variants ship their own lab but this one has none: hide the download even if the mission has a file. */
  labUnavailable?: boolean;
}

/** Other players'/bots' row while the room is live (api-contract 7): ranking fields only, no detail fields. */
export interface CompetitionLiveMember {
  userId: number;
  username: string;
  joinedAt: string;
  isBot: number;
  /** Bot icon name; real players are null (initials fallback). */
  avatar: string | null;
  isCurrentUser: boolean;
  rank: number;
  score: number;
  solvedCount: number;
  status: 'active' | 'finished' | 'disqualified';
}

// Own row, host view and finished rooms carry the full row; other live rows are CompetitionLiveMember
// (detail fields below absent), so every detail field stays optional.
export interface CompetitionMember {
  userId: number;
  username: string;
  joinedAt: string;
  finishedAt?: string | null;
  correctCount?: number;
  hintsUsed?: number;
  elapsedMs?: number | null;
  score?: number;
  /** Equal standings share a rank. */
  rank?: number;
  isCurrentUser: boolean;
  isBot: number;
  status: 'active' | 'finished' | 'left' | 'disqualified';
  lastSolvedAt?: string | null;
  solvedCount?: number;
  botDifficulty?: 'easy' | 'medium' | 'hard';
  avatar?: string | null;
}

export interface CompetitionRoomState {
  room: {
    id: number;
    code: string;
    missionId: number;
    missionTitle: string;
    missionDescription: string;
    scenarioText: string;
    category: string;
    difficulty: string;
    packetTracerFile: string;
    hostUserId: number;
    hostName: string;
    status: 'waiting' | 'lobby' | 'countdown' | 'running' | 'finished' | 'cancelled';
    durationSeconds: number;
    startedAt: string | null;
    endedAt: string | null;
    endedBy: number | null;
    endReason: 'all_finished' | 'timeout' | 'host_ended' | 'host_cancelled' | null;
    roomName: string | null;
    maxParticipants: number | null;
    remainingSeconds: number;
    createdAt: string;
  };
  missions: CompetitionMission[];
  members: CompetitionMember[];
  isHost: boolean;
  serverTime: string;
  /** Missions the caller has already solved in this room. */
  solvedMissionIds?: number[];
}

export interface CompetitionHint {
  id: number;
  hintOrder: number;
  penalty?: number;
  hintText: string | null;
  isUnlocked: number;
}

export interface CompetitionQuestion {
  id: number;
  question: string;
  orderIndex: number;
  inputType: 'ip' | 'text';
  answerMask: string;
  submittedAnswer: string | null;
  isCorrect: number | null;
}

export interface CategoryProgress {
  category: string;
  total: number;
  completed: number;
  percentage: number;
}

export interface AssessmentResult {
  pretest: { score: number; completedAt: string } | null;
  posttest: { score: number; completedAt: string } | null;
  improvement: number | null;
}

// Per-module pre/post-tests (docs/api-contract.md 10B). Answers/explanations
// are never part of the question payload; post-test feedback arrives on submit.
export interface LocalizedText { th: string; en: string }
export type ModuleAssessmentPhase = 'pretest' | 'posttest';
export type ModuleAssessmentOption = 'A' | 'B' | 'C' | 'D';
export interface ModuleAssessmentQuestion {
  id: number;
  objective: string | null;
  difficulty: string | null;
  question: LocalizedText;
  options: Record<ModuleAssessmentOption, LocalizedText>;
}
export interface ModuleAssessmentResponse {
  assessment: { id: number; title: string; moduleId: string; phase: ModuleAssessmentPhase; description: string } | null;
  questions: ModuleAssessmentQuestion[];
  submitted: { score: number; completedAt: string } | null;
}
export interface ModuleAssessmentSubmitResponse {
  moduleId: string;
  phase: ModuleAssessmentPhase;
  assessmentId: number;
  score: number;
  correctCount: number;
  totalQuestions: number;
  /** false for post-test retakes (review only, not counted in research results). */
  isScoring?: boolean;
  results?: Array<{ questionId: number; selectedAnswer: ModuleAssessmentOption; isCorrect: boolean; explanation: LocalizedText }>;
}
export interface ModuleAssessmentScore { score: number; correctCount: number | null; totalQuestions: number; completedAt: string }
export interface ModuleAssessmentResults {
  moduleId: string;
  pretest: ModuleAssessmentScore | null;
  /** First post-test attempt (the research score). */
  posttest: ModuleAssessmentScore | null;
  posttestAttempts?: number;
  improvement: number | null;
  normalizedGain: number | null;
}

/** Error thrown by `request()` in services/api.ts; `status` is the HTTP status code. */
export type ApiError = Error & { status?: number; code?: string; body?: Record<string, unknown> };

/** Learning lab file metadata from server/learningLabs.ts (router not mounted yet, see api-contract 10). */
export interface LearningLabFile { moduleId: string; filename: string; size: number; updatedAt: string; downloadUrl: string }

export interface ModuleAssessmentStatus {
  moduleId: string;
  hasPretest: boolean;
  hasPosttest: boolean;
  pretest: { done: boolean; score: number | null } | null;
  posttest: { done: boolean; firstScore: number | null; attempts: number } | null;
}
export interface ModuleAssessmentStatusResponse { modules: ModuleAssessmentStatus[] }

/** Admin view of a mission variant (api-contract 10A.3). Never contains the flag or its hash. */
export interface AdminVariant {
  id: number;
  missionId: number;
  missionTitle: string;
  name: string;
  description: string;
  scenarioText: string;
  topology: Record<string, unknown> | null;
  checklists: unknown[];
  isActive: boolean;
  hasFlag: boolean;
  pkaFilename: string | null;
  pkaFileSize: number | null;
  pkaUploadedAt: string | null;
  /** Google Drive link of the .pka (null = none). */
  driveUrl: string | null;
  assignmentCount: number;
  createdAt: string;
  updatedAt: string;
}
/** Create/update body. `flag` omitted on update keeps the stored hash. */
export interface AdminVariantInput {
  missionId?: number;
  name: string;
  description: string;
  scenarioText: string;
  topology: Record<string, unknown>;
  checklists: unknown[];
  isActive: boolean;
  flag?: string;
  /** Omit = keep, '' or null = clear. */
  driveUrl?: string | null;
}
export type AdminFlagSubmissionResult = 'correct' | 'incorrect' | 'other_variant';
export interface AdminFlagSubmission {
  id: number;
  userId: number;
  username: string;
  missionId: number;
  missionTitle: string;
  variantId: number | null;
  variantName: string | null;
  matchedVariantId: number | null;
  matchedVariantName: string | null;
  roomId: number | null;
  roomCode: string | null;
  result: AdminFlagSubmissionResult;
  submittedAt: string;
}
export interface AdminFlagSubmissionsResponse { submissions: AdminFlagSubmission[]; total: number; page: number; pageSize: number }
export interface AdminDisqualification {
  id: number;
  roomId: number;
  roomCode: string;
  userId: number;
  username: string;
  missionId: number | null;
  missionTitle: string | null;
  assignedVariantId: number | null;
  submittedVariantId: number | null;
  reason: string;
  createdAt: string;
}
export interface AdminRevokeDisqualificationResponse { success: boolean; memberStatus: 'active' | 'finished'; roomReopened: boolean }
