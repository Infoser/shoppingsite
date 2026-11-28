import type {
  CloseReason,
  ItemCondition,
  ListingCategory,
  ListingStatus,
  MessageCategory,
  PriceMode,
  InquiryStatus,
} from "@/lib/constants";

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: "student" | "admin";
  created_at: string;
};

export type ListingImage = {
  id: string;
  listing_id: string;
  storage_path: string;
  position: number;
  created_at: string;
};

export type Listing = {
  id: string;
  seller_id: string;
  title: string;
  description: string;
  category: ListingCategory;
  condition: ItemCondition;
  price_cents: number;
  price_mode: PriceMode;
  pickup_area: string;
  status: ListingStatus;
  locked_to: string | null;
  created_at: string;
  updated_at: string;
};

export type ListingWithSeller = Listing & {
  seller: Pick<Profile, "id" | "full_name" | "avatar_url"> | null;
  images: ListingImage[];
  inquiry_count: number;
};

export type Inquiry = {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  status: InquiryStatus;
  locked_at: string | null;
  closed_reason: CloseReason | null;
  created_at: string;
  updated_at: string;
};

export type InquiryWithListing = Inquiry & {
  listing: Pick<Listing, "id" | "title" | "status" | "price_cents" | "price_mode"> | null;
  buyer: Pick<Profile, "id" | "full_name" | "avatar_url"> | null;
  seller: Pick<Profile, "id" | "full_name" | "avatar_url"> | null;
  last_message: Message | null;
  message_count: number;
};

export type Message = {
  id: string;
  inquiry_id: string;
  author_id: string;
  category: MessageCategory;
  body: string;
  created_at: string;
};

export type MessageWithAuthor = Message & {
  author: Pick<Profile, "id" | "full_name" | "avatar_url"> | null;
};

export type Report = {
  id: string;
  inquiry_id: string;
  reporter_id: string;
  reason: string;
  created_at: string;
};

export type ReportWithContext = Report & {
  inquiry: InquiryWithListing | null;
  reporter: Pick<Profile, "id" | "full_name"> | null;
};
