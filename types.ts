
export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password?: string; // Stored hashed in a real backend
  points: number;
  registeredAt: string; // ISO string
}

export type RechargeStatus = 'pending' | 'approved' | 'rejected';

export interface RechargeRequest {
  id: string;
  userId: string;
  receiptImage: string; // base64 encoded image
  status: RechargeStatus;
  submittedAt: string;
  processedAt?: string; // ISO string, set on approval/rejection
  pointsAwarded?: number;
  receiptDate?: string | null;
  receiptTime?: string | null;
  receiptNumber?: string | null;
}

export type FeedbackType = 'bug' | 'suggestion' | 'general';

export interface Feedback {
  id:string;
  userId?: string;
  type: FeedbackType;
  message: string;
  submittedAt: string;
}

// Represent a geofence area defined by the admin
export interface Geofence {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radius: number; // in meters
  message: string;
}

export interface CompanyInfo {
  name: string;
  logo: string; // base64 encoded image
}

export interface ScheduledEmail {
  id: string;
  subject: string;
  body: string;
  sendAt: string; // ISO string
  targetUserId: 'all' | string;
  status: 'scheduled' | 'sent' | 'failed';
  from: string;
}