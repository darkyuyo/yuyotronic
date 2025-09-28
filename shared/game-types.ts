export type SessionPhase = "lobby" | "collecting" | "presenting" | "summary";

export type Player = {
  id: string;
  name: string;
  isAdmin: boolean;
  joinedAt: number;
};

export type QuestionSubmission = {
  id: string;
  fromId: string;
  toId: string;
  text: string;
  createdAt: number;
};

export type PresentedQuestion = QuestionSubmission & {
  decision?: "answer" | "take";
  answer?: string;
  resolvedAt?: number;
};

export type RoundState = {
  id: string;
  submissions: Record<string, QuestionSubmission>;
  queue: PresentedQuestion[];
  currentIndex: number;
  startedAt: number;
};

export type CompletedRound = {
  id: string;
  questions: PresentedQuestion[];
  completedAt: number;
};

export type Session = {
  id: string;
  code: string;
  createdAt: number;
  players: Player[];
  phase: SessionPhase;
  currentRound: RoundState | null;
  lastCompletedRound: CompletedRound | null;
};

export type SessionWithPlayer = {
  session: Session;
  player: Player;
};

export type CreateSessionRequest = {
  name: string;
};

export type JoinSessionRequest = {
  code: string;
  name: string;
};

export type StartRoundRequest = {
  playerId: string;
};

export type SubmitQuestionRequest = {
  playerId: string;
  toId: string;
  text: string;
};

export type BeginPresentationRequest = {
  playerId: string;
};

export type ResolveQuestionRequest = {
  playerId: string;
  decision: "answer" | "take";
  answer?: string;
};

export type GoBackToLobbyRequest = {
  playerId: string;
};

export type LeaveSessionRequest = {
  playerId: string;
};

export type SessionResponse = {
  session: Session;
};

export type SessionSummaryResponse = SessionWithPlayer;
