import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export type SystemAnnouncementRow = {
  id: string;
  title: string;
  message: string;
  type: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type AnnouncementsDatabase = {
  public: {
    Tables: {
      system_announcements: {
        Row: SystemAnnouncementRow;
        Insert: {
          id?: string;
          title: string;
          message: string;
          type?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          message?: string;
          type?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export function fromSystemAnnouncements(client: SupabaseClient<Database>) {
  return (client as unknown as SupabaseClient<AnnouncementsDatabase>).from("system_announcements");
}
