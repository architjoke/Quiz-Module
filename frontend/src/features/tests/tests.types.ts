export type TestListItem = {
  id: string;
  cmaPartId: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  totalMarks: number;
  passingScore: number;
  availableFrom: string | null;
  availableTo: string | null;
  cmaPart: { id: string; title: string; slug: string };
  questionCount: number;
  lastAttempt: {
    id: string;
    status: string;
    startedAt: string;
    submittedAt: string | null;
    score: number | null;
    passed: boolean | null;
  } | null;
};

export type AttemptInfo = {
  id: string;
  testId: string;
  title: string;
  status: string;
  startedAt: string;
  expiresAt: string;
  durationMinutes: number;
  totalMarks: number;
  secondsRemaining: number;
};

export type AttemptOption = {
  id: string;
  optionText: string;
  displayOrder: number;
};

export type AttemptQuestion = {
  questionId: string;
  displayOrder: number;
  marks: number;
  questionType: string | null;
  questionText: string;
  difficulty: string | null;
  topic: { id: string; title: string } | null;
  options: AttemptOption[];
};

export type AttemptAnswer = {
  questionId: string;
  selectedOptionId?: string | null;
  numericAnswer?: number | null;
  timeSpentSeconds?: number | null;
};

export type StartTestPayload = {
  attempt: AttemptInfo;
  questions: AttemptQuestion[];
  answers: AttemptAnswer[];
  resumed: boolean;
};

export type SaveAnswerInput = {
  questionId: string;
  selectedOptionId?: string | null;
  numericAnswer?: number | null;
  timeSpentSeconds?: number;
};

export type SaveAnswersResult = {
  attemptId: string;
  status: string;
  savedCount: number;
  savedAt: string;
  expiresAt: string;
  secondsRemaining: number;
};

export type ResultQuestion = {
  questionId: string;
  displayOrder: number;
  marks: number;
  marksAwarded: number;
  questionType: string | null;
  questionText: string;
  explanation: string | null;
  topic: { id: string; title: string } | null;
  options: (AttemptOption & { isCorrect: boolean })[];
  selectedOptionId: string | null;
  numericAnswer: number | null;
  correctOptionId: string | null;
  correctNumeric: number | null;
  isCorrect: boolean | null;
  timeSpentSeconds: number | null;
};

export type TestResult = {
  attempt: {
    id: string;
    testId: string;
    title: string;
    status: string;
    startedAt: string;
    submittedAt: string | null;
    expiresAt: string;
  };
  summary: {
    score: number;
    totalMarks: number;
    percentage: number;
    passingScore: number;
    passed: boolean;
    totalQuestions: number;
    correct: number;
    incorrect: number;
    unanswered: number;
  };
  topicResults: {
    topic: { id: string; title: string };
    totalQuestions: number;
    correctCount: number;
    score: number;
    accuracy: number;
    timeSpentSeconds: number | null;
  }[];
  questions: ResultQuestion[];
};
