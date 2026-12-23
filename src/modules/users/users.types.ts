import type { BloodGroup } from "../donation-requests/donation-requests.types.ts";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  image: string;
  phone: string;
  bloodGroup: BloodGroup | "";
  district: string;
  upazila: string;
  role: string;
  status: string;
}

export interface UpdateUserProfileInput {
  name: string;
  image?: string;
  phone?: string;
  bloodGroup: BloodGroup;
  district: string;
  upazila: string;
}

export interface AdminUpdateUserInput {
  name?: string;
  bloodGroup?: BloodGroup | "";
  district?: string;
  upazila?: string;
  role?: "donor" | "volunteer" | "admin";
  status?: "active" | "blocked";
}
