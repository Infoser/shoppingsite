import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Inquiry, InquiryWithListing, MessageWithAuthor } from "@/lib/types";

const INQUIRY_SELECT = `
  *,
  listing:listings!inquiries_listing_id_fkey(id, title, status, price_cents, price_mode),
  buyer:public_profiles!inquiries_buyer_id_fkey(id, full_name, avatar_url),
  seller:public_profiles!inquiries_seller_id_fkey(id, full_name, avatar_url),
  messages(id, inquiry_id, author_id, category, body, created_at)
`;

type InquiryRow = Inquiry & {
  listing: InquiryWithListing["listing"];
  buyer: InquiryWithListing["buyer"];
  seller: InquiryWithListing["seller"];
  messages: MessageWithAuthor[];
};

function shape(row: InquiryRow): InquiryWithListing {
  const messages = (row.messages ?? []).toSorted((a, b) => a.created_at.localeCompare(b.created_at));
  return {
    ...row,
    last_message: messages.at(-1) ?? null,
    message_count: messages.length,
  };
}

/** All inquiries for a seller (across their listings), newest activity first. */
export const getSellerInquiries = cache(async (sellerId: string): Promise<InquiryWithListing[]> => {
  if (!isSupabaseConfigured) return [];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inquiries")
    .select(INQUIRY_SELECT)
    .eq("seller_id", sellerId)
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("[getSellerInquiries]", error.message);
    return [];
  }

  return ((data ?? []) as unknown as InquiryRow[]).map(shape);
});

/** All inquiries for a buyer, newest activity first. */
export const getBuyerInquiries = cache(async (buyerId: string): Promise<InquiryWithListing[]> => {
  if (!isSupabaseConfigured) return [];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inquiries")
    .select(INQUIRY_SELECT)
    .eq("buyer_id", buyerId)
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("[getBuyerInquiries]", error.message);
    return [];
  }

  return ((data ?? []) as unknown as InquiryRow[]).map(shape);
});

/** Inquiries on one listing (owner view). */
export const getListingInquiries = cache(async (listingId: string): Promise<InquiryWithListing[]> => {
  if (!isSupabaseConfigured) return [];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inquiries")
    .select(INQUIRY_SELECT)
    .eq("listing_id", listingId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("[getListingInquiries]", error.message);
    return [];
  }

  return ((data ?? []) as unknown as InquiryRow[]).map(shape);
});

/** A single thread with its messages. */
export const getThread = cache(
  async (inquiryId: string): Promise<{ inquiry: InquiryWithListing; messages: MessageWithAuthor[] } | null> => {
    if (!isSupabaseConfigured) return null;

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("inquiries")
      .select(INQUIRY_SELECT)
      .eq("id", inquiryId)
      .maybeSingle();

    if (error) {
      console.error("[getThread]", error.message);
      return null;
    }
    if (!data) return null;

    const row = data as unknown as InquiryRow;
    const messages = (row.messages ?? []).toSorted((a, b) => a.created_at.localeCompare(b.created_at));

    return { inquiry: shape(row), messages };
  },
);

/** Messages for a thread, ordered oldest → newest. */
export const getThreadMessages = cache(
  async (inquiryId: string): Promise<MessageWithAuthor[]> => {
    if (!isSupabaseConfigured) return [];

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("messages")
      .select("*, author:public_profiles!messages_author_id_fkey(id, full_name, avatar_url)")
      .eq("inquiry_id", inquiryId)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("[getThreadMessages]", error.message);
      return [];
    }

    return (data ?? []) as MessageWithAuthor[];
  },
);
