export type Role = 'CANDIDATE' | 'RECRUITER' | 'PLATFORM_ADMINISTRATOR';
export type UserStatus = 'ACTIVE' | 'PENDING' | 'REJECTED' | 'INACTIVE';

export interface RegisterRequest {
  email: string;
  password: string;
  confirmPassword?: string;
  fullName: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
}

export interface TokenResponse {
  accessToken: string;
  tokenType: string;
  expiresAt: string;
}

export interface UserView {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  role: Role;
  status: UserStatus;
  createdAt?: string;
}

export interface Business {
  id: string;
  ownerUserId?: string;
  name: string;
  description?: string;
  website?: string;
  industry?: string;
  address?: string;
  city?: string;
  country?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
  updatedAt?: string;
}
export type BusinessRequest = Pick<Business, 'name' | 'description' | 'website' | 'industry' | 'address' | 'city' | 'country'>;

export type JobStatus = 'OPEN' | 'CLOSED' | 'DELETED';
export interface Job {
  id: string;
  businessId: string;
  createdByUserId?: string;
  title: string;
  description: string;
  location?: string;
  contractType?: string;
  postText?: string | null;
  imageUrl?: string | null;
  authorName?: string;
  authorHeadline?: string;
  authorAvatarUrl?: string | null;
  reactionCount?: number;
  likedByMe?: boolean;
  status: JobStatus;
  createdAt: string;
  updatedAt: string;
  businessName?: string;
  businessIndustry?: string;
  businessCity?: string;
  businessCountry?: string;
  businessWebsite?: string;
  businessDescription?: string;
  /** Only in recruiter/admin views */
  applicationCount?: number | null;
  /** Optional candidate CV recommendation metadata, attached by the jobs page. */
  matchScore?: number;
  matchReason?: string;
}
export type JobRequest = Pick<Job, 'businessId' | 'title' | 'description' | 'location' | 'contractType' | 'postText'>;

export type ApplicationStatus = 'PENDING' | 'REVIEWING' | 'INTERVIEW' | 'HIRED' | 'REJECTED' | 'UNAVAILABLE';
export interface Application {
  id: string;
  jobId: string;
  candidateId: string;
  candidateCvId: string;
  message?: string;
  jobTitle?: string;
  businessName?: string;
  candidateName?: string;
  candidateEmail?: string;
  status: ApplicationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationAiScore {
  score: number;
  detailScore?: number;
  matchedSkills?: string[];
  missingSkills?: string[];
  strengths?: string[];
  evidence?: Record<string, unknown>;
  detailBreakdown?: Record<string, unknown>;
  scoringMode?: string;
  coach?: {summary?: string; strengths?: string[]; gaps?: string[]; suggestedEdits?: string[]} | null;
}

export interface CandidateCv {
  id: string;
  candidateId: string;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  status: 'ACTIVE' | 'DELETED';
  uploadedAt: string;
  deletedAt?: string;
}

export interface CvAnalysis {
  id: string;
  cvId: string;
  analysisType: string;
  provider: string;
  model: string;
  fallbackUsed?: boolean;
  textSimilarityScore?: number | null;
  skillCoverageScore?: number | null;
  scoringMode?: string | null;
  semanticModel?: string | null;
  coach?: {summary?: string; strengths?: string[]; gaps?: string[]; suggestedEdits?: string[]} | null;
  score: number;
  skills: string[];
  matchedKeywords: string[];
  missingKeywords: string[];
  suggestions: string[];
  createdAt: string;
}

export interface AdminAiEvaluationRequest { resumeText: string; jobDescription: string; }
export interface AdminAiEvaluation {
  score: number; compatibilityScore: number; textSimilarityScore?: number; skillCoverageScore?: number;
  detailScore?: number; detailBreakdown?: Record<string, unknown>; evidence?: Record<string, unknown>;
  matchedSkills: string[]; missingSkills: string[]; detectedSkills: string[]; strengths: string[]; improvements: string[];
  coach?: {summary?: string; strengths?: string[]; gaps?: string[]; suggestedEdits?: string[]};
  scoringMode?: string; semanticModel?: string; provider?: string; model?: string; fallbackUsed: boolean;
  extractedText?: string;
}

export interface JobRecommendation {
  jobId: string;
  title: string;
  location?: string;
  score: number;
  reason: string;
}

export interface Notification {
  id: string;
  recipientEmail?: string;
  recipientRole?: string;
  title: string;
  message: string;
  type: 'GENERAL' | 'APPLICATION_UPDATE' | 'INTERVIEW_SCHEDULED' | 'RECRUITMENT_ALERT' | 'SYSTEM_ALERT' | 'SUBSCRIPTION_UPDATE' | string;
  eventType?: string;
  /** In-app route to open */
  link?: string;
  read: boolean;
  readAt?: string;
  createdAt: string;
}

export type SubscriptionAudience = 'CANDIDATE' | 'RECRUITER';
export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED' | 'SUSPENDED';
export interface SubscriptionPlan {
  id: string;
  planCode: string;
  displayName: string;
  description?: string;
  audience: SubscriptionAudience;
  price: number;
  currency: string;
  billingPeriodDays: number;
  trialDays: number;
  active: boolean;
  features: string[];
  createdAt?: string;
  updatedAt?: string;
}
export type PlanRequest = Omit<SubscriptionPlan, 'id' | 'createdAt' | 'updatedAt'>;
export interface Subscription {
  id: string;
  ownerId: string;
  audience: SubscriptionAudience;
  planCode: string;
  planName: string;
  status: SubscriptionStatus;
  startsAt: string;
  endsAt: string;
  cancelledAt?: string;
  autoRenew: boolean;
  pendingPlanCode?: string;
  changeEffectiveAt?: string;
  createdAt?: string;
}
export interface SubscriptionHistory {
  id: string;
  subscriptionId: string;
  action: string;
  fromStatus?: string;
  toStatus: string;
  fromPlanCode?: string;
  toPlanCode?: string;
  details?: string;
  occurredAt: string;
}
export interface Invoice {
  id: string;
  subscriptionId: string;
  planCode: string;
  amount: number;
  currency: string;
  status: 'PAID' | 'FAILED' | 'VOID';
  issuedAt: string;
}

export type InterviewStatus = 'SCHEDULED' | 'DONE' | 'CANCELLED';
export interface DelayRequest {
  id: string;
  interviewId: string;
  requestedByUserId: string;
  proposedScheduledAt: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  resolvedAt?: string;
}
export interface Interview {
  id: string;
  applicationId: string;
  candidateId: string;
  recruiterId: string;
  jobId?: string;
  jobTitle?: string;
  candidateName?: string;
  scheduledAt: string;
  durationMinutes: number;
  /** optional outside link; every interview also has a SmartRecruit video room */
  externalMeetingUrl?: string | null;
  notes?: string;
  status: InterviewStatus;
  pendingDelayRequest?: DelayRequest | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AnalyticsOverview {
  publishedJobs: number;
  closedJobs: number;
  applications: number;
  interviews: number;
  hires: number;
  applicationsByStatus: Record<string, number>;
  generatedAt: string;
}
export interface OfferMetric {
  jobId: string;
  title: string;
  status: string;
  applications: number;
  lastActivityAt: string;
}
export interface ApplicationMetric {
  status: string;
  count: number;
  lastActivityAt: string;
}

export interface Page<T> {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}
export interface JwtPayload {
  sub?: string;
  user_id?: string;
  name?: string;
  roles?: Role[];
  exp?: number;
  iss?: string;
}
