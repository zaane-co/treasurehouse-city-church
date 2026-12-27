// Generated from the production database structure (public schema). Regenerate after each migration: npm run db:types
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      analytics_archives: {
        Row: {
          archived_at: string
          bytes: number
          day: string
          events: number
          first_id: number
          id: number
          last_id: number
          object_key: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string
          bytes: number
          day: string
          events: number
          first_id: number
          id?: never
          last_id: number
          object_key: string
        }
        Update: {
          archived_at?: string
          bytes?: number
          day?: string
          events?: number
          first_id?: number
          id?: never
          last_id?: number
          object_key?: string
        }
        Relationships: []
      }
      analytics_daily: {
        Row: {
          day: string
          event: string
          events: number
          organization_id: string
          people: number
        }
        ComputedFields: never
        Insert: {
          day: string
          event: string
          events: number
          organization_id: string
          people: number
        }
        Update: {
          day?: string
          event?: string
          events?: number
          organization_id?: string
          people?: number
        }
        Relationships: [
          {
            foreignKeyName: "analytics_daily_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_events: {
        Row: {
          event: string
          id: number
          occurred_at: string
          organization_id: string | null
          profile_id: string | null
          props: NonNullable<Json>
          received_at: string
          source: string
        }
        ComputedFields: never
        Insert: {
          event: string
          id?: never
          occurred_at: string
          organization_id?: string | null
          profile_id?: string | null
          props?: NonNullable<Json>
          received_at?: string
          source: string
        }
        Update: {
          event?: string
          id?: never
          occurred_at?: string
          organization_id?: string | null
          profile_id?: string | null
          props?: NonNullable<Json>
          received_at?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_events_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_rollup_state: {
        Row: {
          id: boolean
          rolled_through: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          rolled_through: string
        }
        Update: {
          id?: boolean
          rolled_through?: string
        }
        Relationships: []
      }
      announcements: {
        Row: {
          audience_reference_id: string | null
          audience_type: string
          body: string
          branch_id: string | null
          created_at: string
          created_by_profile_id: string | null
          id: string
          organization_id: string
          pin_roles: Database["public"]["Enums"]["church_role"][] | null
          pinned_until: string | null
          publish_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience_reference_id?: string | null
          audience_type?: string
          body: string
          branch_id?: string | null
          created_at?: string
          created_by_profile_id?: string | null
          id?: string
          organization_id: string
          pin_roles?: Database["public"]["Enums"]["church_role"][] | null
          pinned_until?: string | null
          publish_at?: string
          title: string
          updated_at?: string
        }
        Update: {
          audience_reference_id?: string | null
          audience_type?: string
          body?: string
          branch_id?: string | null
          created_at?: string
          created_by_profile_id?: string | null
          id?: string
          organization_id?: string
          pin_roles?: Database["public"]["Enums"]["church_role"][] | null
          pinned_until?: string | null
          publish_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_created_by_profile_id_fkey"
            columns: ["created_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      areas: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          is_active: boolean
          leader_member_id: string | null
          name: string
          organization_id: string
          updated_at: string
          zone_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          leader_member_id?: string | null
          name: string
          organization_id: string
          updated_at?: string
          zone_id: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          leader_member_id?: string | null
          name?: string
          organization_id?: string
          updated_at?: string
          zone_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "areas_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "areas_leader_member_id_fkey"
            columns: ["leader_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "areas_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "areas_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          attendance_session_id: string
          check_in_at: string | null
          created_at: string
          guest_name: string | null
          id: string
          member_id: string | null
          note: string | null
          status: Database["public"]["Enums"]["attendance_status"]
        }
        ComputedFields: never
        Insert: {
          attendance_session_id: string
          check_in_at?: string | null
          created_at?: string
          guest_name?: string | null
          id?: string
          member_id?: string | null
          note?: string | null
          status?: Database["public"]["Enums"]["attendance_status"]
        }
        Update: {
          attendance_session_id?: string
          check_in_at?: string | null
          created_at?: string
          guest_name?: string | null
          id?: string
          member_id?: string | null
          note?: string | null
          status?: Database["public"]["Enums"]["attendance_status"]
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_attendance_session_id_fkey"
            columns: ["attendance_session_id"]
            isOneToOne: false
            referencedRelation: "attendance_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_sessions: {
        Row: {
          branch_id: string | null
          category: string
          created_at: string
          event_id: string | null
          group_id: string | null
          id: string
          organization_id: string
          program_id: string | null
          session_date: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          category?: string
          created_at?: string
          event_id?: string | null
          group_id?: string | null
          id?: string
          organization_id: string
          program_id?: string | null
          session_date: string
          title: string
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          category?: string
          created_at?: string
          event_id?: string | null
          group_id?: string | null
          id?: string
          organization_id?: string
          program_id?: string | null
          session_date?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_sessions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_sessions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_sessions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_sessions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_sessions_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_events: {
        Row: {
          action: string
          actor_profile_id: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          organization_id: string
          resource_id: string | null
          resource_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_profile_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          organization_id: string
          resource_id?: string | null
          resource_type: string
        }
        Update: {
          action?: string
          actor_profile_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          organization_id?: string
          resource_id?: string | null
          resource_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_actor_profile_id_fkey"
            columns: ["actor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      bible_verses: {
        Row: {
          book: string
          chapter: number
          text: string
          translation: string
          verse: number
        }
        ComputedFields: never
        Insert: {
          book: string
          chapter: number
          text: string
          translation: string
          verse: number
        }
        Update: {
          book?: string
          chapter?: number
          text?: string
          translation?: string
          verse?: number
        }
        Relationships: []
      }
      branch_access: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          profile_id: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "branch_access_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branch_access_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      branch_leader_assignments: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          leader_role: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          leader_role?: string
          member_id: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          leader_role?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "branch_leader_assignments_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branch_leader_assignments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      branches: {
        Row: {
          address_line_1: string | null
          address_line_2: string | null
          city: string | null
          code: string | null
          country: string | null
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string
          pastor_member_id: string | null
          phone: string | null
          postal_code: string | null
          region: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_line_1?: string | null
          address_line_2?: string | null
          city?: string | null
          code?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
          pastor_member_id?: string | null
          phone?: string | null
          postal_code?: string | null
          region?: string | null
          updated_at?: string
        }
        Update: {
          address_line_1?: string | null
          address_line_2?: string | null
          city?: string | null
          code?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          pastor_member_id?: string | null
          phone?: string | null
          postal_code?: string | null
          region?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branches_pastor_member_id_fkey"
            columns: ["pastor_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      broadcasts: {
        Row: {
          announcement_id: string | null
          audience: string
          body: string
          branch_id: string | null
          category: string
          created_at: string
          created_by_profile_id: string
          group_id: string | null
          id: string
          organization_id: string
          pushed: number | null
          recipients: number | null
          send_at: string
          sent_at: string | null
          status: string
          title: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          announcement_id?: string | null
          audience: string
          body: string
          branch_id?: string | null
          category: string
          created_at?: string
          created_by_profile_id: string
          group_id?: string | null
          id?: string
          organization_id: string
          pushed?: number | null
          recipients?: number | null
          send_at?: string
          sent_at?: string | null
          status?: string
          title: string
          url?: string | null
        }
        Update: {
          announcement_id?: string | null
          audience?: string
          body?: string
          branch_id?: string | null
          category?: string
          created_at?: string
          created_by_profile_id?: string
          group_id?: string | null
          id?: string
          organization_id?: string
          pushed?: number | null
          recipients?: number | null
          send_at?: string
          sent_at?: string | null
          status?: string
          title?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "broadcasts_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "broadcasts_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "broadcasts_created_by_profile_id_fkey"
            columns: ["created_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "broadcasts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "broadcasts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
        }
        Relationships: []
      }
      course_completions: {
        Row: {
          completed_at: string
          completed_by_profile_id: string | null
          course_id: string
          created_at: string
          id: string
          member_id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          completed_by_profile_id?: string | null
          course_id: string
          created_at?: string
          id?: string
          member_id: string
          note?: string | null
        }
        Update: {
          completed_at?: string
          completed_by_profile_id?: string | null
          course_id?: string
          created_at?: string
          id?: string
          member_id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_completions_completed_by_profile_id_fkey"
            columns: ["completed_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_completions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_completions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          created_at: string
          curriculum_document_id: string | null
          description: string | null
          id: string
          program_id: string
          sequence_no: number
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          curriculum_document_id?: string | null
          description?: string | null
          id?: string
          program_id: string
          sequence_no?: number
          title: string
        }
        Update: {
          created_at?: string
          curriculum_document_id?: string | null
          description?: string | null
          id?: string
          program_id?: string
          sequence_no?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_curriculum_document_id_fkey"
            columns: ["curriculum_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courses_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      devices: {
        Row: {
          created_at: string
          id: string
          label: string | null
          last_seen_at: string
          profile_id: string | null
          revoked_at: string | null
          session_id: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          last_seen_at?: string
          profile_id?: string | null
          revoked_at?: string | null
          session_id: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          last_seen_at?: string
          profile_id?: string | null
          revoked_at?: string | null
          session_id?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "devices_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      devotional_pushes: {
        Row: {
          attempts: number
          day: string
          job_id: string | null
          organization_id: string
          status: string
          status_code: number | null
          subscription_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          day: string
          job_id?: string | null
          organization_id: string
          status?: string
          status_code?: number | null
          subscription_id: string
        }
        Update: {
          attempts?: number
          day?: string
          job_id?: string | null
          organization_id?: string
          status?: string
          status_code?: number | null
          subscription_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "devotional_pushes_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devotional_pushes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devotional_pushes_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "push_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      devotional_readings: {
        Row: {
          devotional_id: string | null
          finished_at: string
          organization_id: string
          profile_id: string
          read_on: string
          recorded_at: string
        }
        ComputedFields: never
        Insert: {
          devotional_id?: string | null
          finished_at: string
          organization_id: string
          profile_id: string
          read_on: string
          recorded_at?: string
        }
        Update: {
          devotional_id?: string | null
          finished_at?: string
          organization_id?: string
          profile_id?: string
          read_on?: string
          recorded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "devotional_readings_devotional_id_fkey"
            columns: ["devotional_id"]
            isOneToOne: false
            referencedRelation: "devotionals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devotional_readings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devotional_readings_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      devotionals: {
        Row: {
          approved_at: string | null
          approved_by_profile_id: string | null
          bible_reading: string | null
          created_at: string
          created_by_profile_id: string | null
          devotional_date: string | null
          exhortation: string | null
          from_library: boolean
          further_reading: string | null
          id: string
          library_id: string | null
          memory_verse_ref: string | null
          memory_verse_text: string | null
          organization_id: string
          prayer_point: string | null
          review_note: string | null
          status: string
          topic: string
          updated_at: string
          updated_by_profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by_profile_id?: string | null
          bible_reading?: string | null
          created_at?: string
          created_by_profile_id?: string | null
          devotional_date?: string | null
          exhortation?: string | null
          from_library?: boolean
          further_reading?: string | null
          id?: string
          library_id?: string | null
          memory_verse_ref?: string | null
          memory_verse_text?: string | null
          organization_id: string
          prayer_point?: string | null
          review_note?: string | null
          status?: string
          topic: string
          updated_at?: string
          updated_by_profile_id?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by_profile_id?: string | null
          bible_reading?: string | null
          created_at?: string
          created_by_profile_id?: string | null
          devotional_date?: string | null
          exhortation?: string | null
          from_library?: boolean
          further_reading?: string | null
          id?: string
          library_id?: string | null
          memory_verse_ref?: string | null
          memory_verse_text?: string | null
          organization_id?: string
          prayer_point?: string | null
          review_note?: string | null
          status?: string
          topic?: string
          updated_at?: string
          updated_by_profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "devotionals_approved_by_profile_id_fkey"
            columns: ["approved_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devotionals_created_by_profile_id_fkey"
            columns: ["created_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devotionals_library_id_fkey"
            columns: ["library_id"]
            isOneToOne: false
            referencedRelation: "devotionals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devotionals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devotionals_updated_by_profile_id_fkey"
            columns: ["updated_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          branch_id: string | null
          byte_size: number | null
          content_type: string
          created_at: string
          filename: string
          folder: string
          id: string
          member_id: string | null
          object_key: string
          organization_id: string
          program_id: string | null
          status: string
          title: string
          updated_at: string
          uploaded_by_profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          byte_size?: number | null
          content_type: string
          created_at?: string
          filename: string
          folder?: string
          id?: string
          member_id?: string | null
          object_key: string
          organization_id: string
          program_id?: string | null
          status?: string
          title: string
          updated_at?: string
          uploaded_by_profile_id?: string | null
        }
        Update: {
          branch_id?: string | null
          byte_size?: number | null
          content_type?: string
          created_at?: string
          filename?: string
          folder?: string
          id?: string
          member_id?: string | null
          object_key?: string
          organization_id?: string
          program_id?: string | null
          status?: string
          title?: string
          updated_at?: string
          uploaded_by_profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_uploaded_by_profile_id_fkey"
            columns: ["uploaded_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_deliveries: {
        Row: {
          bounced_at: string | null
          created_at: string
          delivered_at: string | null
          id: string
          last_provider_event_at: string | null
          notification_job_id: string
          provider_event_id: string | null
          provider_message_id: string | null
          raw_event: Json | null
          recipient_email: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bounced_at?: string | null
          created_at?: string
          delivered_at?: string | null
          id?: string
          last_provider_event_at?: string | null
          notification_job_id: string
          provider_event_id?: string | null
          provider_message_id?: string | null
          raw_event?: Json | null
          recipient_email: string
          status?: string
          updated_at?: string
        }
        Update: {
          bounced_at?: string | null
          created_at?: string
          delivered_at?: string | null
          id?: string
          last_provider_event_at?: string | null
          notification_job_id?: string
          provider_event_id?: string | null
          provider_message_id?: string | null
          raw_event?: Json | null
          recipient_email?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_deliveries_notification_job_id_fkey"
            columns: ["notification_job_id"]
            isOneToOne: false
            referencedRelation: "notification_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      event_rsvps: {
        Row: {
          created_at: string
          event_id: string
          guest_count: number
          id: string
          member_id: string
          status: Database["public"]["Enums"]["event_rsvp_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          guest_count?: number
          id?: string
          member_id: string
          status?: Database["public"]["Enums"]["event_rsvp_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_id?: string
          guest_count?: number
          id?: string
          member_id?: string
          status?: Database["public"]["Enums"]["event_rsvp_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_rsvps_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_rsvps_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          branch_id: string | null
          capacity: number | null
          created_at: string
          description: string | null
          ends_at: string | null
          id: string
          location: string | null
          organization_id: string
          program_id: string | null
          reminder_hours_before: number
          rsvp_enabled: boolean
          starts_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          capacity?: number | null
          created_at?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          location?: string | null
          organization_id: string
          program_id?: string | null
          reminder_hours_before?: number
          rsvp_enabled?: boolean
          starts_at: string
          title: string
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          capacity?: number | null
          created_at?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          location?: string | null
          organization_id?: string
          program_id?: string | null
          reminder_hours_before?: number
          rsvp_enabled?: boolean
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      family_relationships: {
        Row: {
          created_at: string
          family_unit_id: string
          id: string
          is_primary_contact: boolean
          member_id: string
          relationship_label: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          family_unit_id: string
          id?: string
          is_primary_contact?: boolean
          member_id: string
          relationship_label: string
        }
        Update: {
          created_at?: string
          family_unit_id?: string
          id?: string
          is_primary_contact?: boolean
          member_id?: string
          relationship_label?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_relationships_family_unit_id_fkey"
            columns: ["family_unit_id"]
            isOneToOne: false
            referencedRelation: "family_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_relationships_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      family_units: {
        Row: {
          branch_id: string | null
          created_at: string
          id: string
          name: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          id?: string
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_units_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_units_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_campaigns: {
        Row: {
          archived_at: string | null
          banner_upload_id: string | null
          created_at: string
          created_by_profile_id: string | null
          description: string | null
          ends_on: string
          id: string
          organization_id: string
          posting_mode: string
          starts_on: string
          tag_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          banner_upload_id?: string | null
          created_at?: string
          created_by_profile_id?: string | null
          description?: string | null
          ends_on: string
          id?: string
          organization_id: string
          posting_mode?: string
          starts_on: string
          tag_id: string
          title: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          banner_upload_id?: string | null
          created_at?: string
          created_by_profile_id?: string | null
          description?: string | null
          ends_on?: string
          id?: string
          organization_id?: string
          posting_mode?: string
          starts_on?: string
          tag_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_campaigns_banner_upload_id_fkey"
            columns: ["banner_upload_id"]
            isOneToOne: false
            referencedRelation: "uploads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_campaigns_created_by_profile_id_fkey"
            columns: ["created_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_campaigns_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_campaigns_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: true
            referencedRelation: "forum_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_comments: {
        Row: {
          author_profile_id: string
          body: string
          created_at: string
          edited_at: string | null
          id: string
          parent_id: string | null
          post_id: string
          removed_reason: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          author_profile_id: string
          body: string
          created_at?: string
          edited_at?: string | null
          id?: string
          parent_id?: string | null
          post_id: string
          removed_reason?: string | null
          status?: string
        }
        Update: {
          author_profile_id?: string
          body?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          parent_id?: string | null
          post_id?: string
          removed_reason?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_comments_author_profile_id_fkey"
            columns: ["author_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "forum_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_mutes: {
        Row: {
          created_at: string
          muted_by_profile_id: string | null
          muted_until: string | null
          organization_id: string
          profile_id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          muted_by_profile_id?: string | null
          muted_until?: string | null
          organization_id: string
          profile_id: string
          reason?: string | null
        }
        Update: {
          created_at?: string
          muted_by_profile_id?: string | null
          muted_until?: string | null
          organization_id?: string
          profile_id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "forum_mutes_muted_by_profile_id_fkey"
            columns: ["muted_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_mutes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_mutes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_posts: {
        Row: {
          amen_count: number
          author_profile_id: string
          body: string
          branch_id: string | null
          comment_count: number
          created_at: string
          edited_at: string | null
          id: string
          image_ids: string[]
          like_count: number
          link_url: string | null
          locked_at: string | null
          organization_id: string
          pinned_at: string | null
          removed_reason: string | null
          status: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          amen_count?: number
          author_profile_id: string
          body: string
          branch_id?: string | null
          comment_count?: number
          created_at?: string
          edited_at?: string | null
          id?: string
          image_ids?: string[]
          like_count?: number
          link_url?: string | null
          locked_at?: string | null
          organization_id: string
          pinned_at?: string | null
          removed_reason?: string | null
          status?: string
          tag_id: string
        }
        Update: {
          amen_count?: number
          author_profile_id?: string
          body?: string
          branch_id?: string | null
          comment_count?: number
          created_at?: string
          edited_at?: string | null
          id?: string
          image_ids?: string[]
          like_count?: number
          link_url?: string | null
          locked_at?: string | null
          organization_id?: string
          pinned_at?: string | null
          removed_reason?: string | null
          status?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_posts_author_profile_id_fkey"
            columns: ["author_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_posts_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_posts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_posts_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "forum_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_reactions: {
        Row: {
          created_at: string
          kind: string
          post_id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          kind: string
          post_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          kind?: string
          post_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_reactions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_reports: {
        Row: {
          comment_id: string | null
          created_at: string
          id: string
          note: string | null
          post_id: string
          reason: string
          reporter_profile_id: string
          resolved_at: string | null
          resolved_by_profile_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          comment_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          post_id: string
          reason: string
          reporter_profile_id: string
          resolved_at?: string | null
          resolved_by_profile_id?: string | null
          status?: string
        }
        Update: {
          comment_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          post_id?: string
          reason?: string
          reporter_profile_id?: string
          resolved_at?: string | null
          resolved_by_profile_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "forum_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_reports_reporter_profile_id_fkey"
            columns: ["reporter_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_reports_resolved_by_profile_id_fkey"
            columns: ["resolved_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_tags: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          id: string
          is_campaign: boolean
          name: string
          organization_id: string
          position: number
          premoderated: boolean
          purpose: string | null
          youth: boolean
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          is_campaign?: boolean
          name: string
          organization_id: string
          position?: number
          premoderated?: boolean
          purpose?: string | null
          youth?: boolean
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          is_campaign?: boolean
          name?: string
          organization_id?: string
          position?: number
          premoderated?: boolean
          purpose?: string | null
          youth?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "forum_tags_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      funds: {
        Row: {
          branch_id: string | null
          code: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          code?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
        }
        Update: {
          branch_id?: string | null
          code?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "funds_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "funds_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      giving_records: {
        Row: {
          amount: number
          branch_id: string | null
          created_at: string
          created_by_profile_id: string | null
          currency: string
          fund_id: string | null
          giving_type: Database["public"]["Enums"]["giving_type"]
          id: string
          member_id: string | null
          note: string | null
          organization_id: string
          payment_method: string
          receipt_number: string | null
          received_at: string
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          branch_id?: string | null
          created_at?: string
          created_by_profile_id?: string | null
          currency?: string
          fund_id?: string | null
          giving_type?: Database["public"]["Enums"]["giving_type"]
          id?: string
          member_id?: string | null
          note?: string | null
          organization_id: string
          payment_method?: string
          receipt_number?: string | null
          received_at?: string
          reference?: string | null
        }
        Update: {
          amount?: number
          branch_id?: string | null
          created_at?: string
          created_by_profile_id?: string | null
          currency?: string
          fund_id?: string | null
          giving_type?: Database["public"]["Enums"]["giving_type"]
          id?: string
          member_id?: string | null
          note?: string | null
          organization_id?: string
          payment_method?: string
          receipt_number?: string | null
          received_at?: string
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "giving_records_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "giving_records_created_by_profile_id_fkey"
            columns: ["created_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "giving_records_fund_id_fkey"
            columns: ["fund_id"]
            isOneToOne: false
            referencedRelation: "funds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "giving_records_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "giving_records_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      group_memberships: {
        Row: {
          ended_at: string | null
          group_id: string
          id: string
          joined_at: string
          member_id: string
          membership_role: string
        }
        ComputedFields: never
        Insert: {
          ended_at?: string | null
          group_id: string
          id?: string
          joined_at?: string
          member_id: string
          membership_role?: string
        }
        Update: {
          ended_at?: string | null
          group_id?: string
          id?: string
          joined_at?: string
          member_id?: string
          membership_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_memberships_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_memberships_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          area_id: string | null
          branch_id: string | null
          category: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          leader_member_id: string | null
          location: string | null
          meeting_day: string | null
          meeting_time: string | null
          name: string
          organization_id: string
          updated_at: string
          zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          area_id?: string | null
          branch_id?: string | null
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          leader_member_id?: string | null
          location?: string | null
          meeting_day?: string | null
          meeting_time?: string | null
          name: string
          organization_id: string
          updated_at?: string
          zone_id?: string | null
        }
        Update: {
          area_id?: string | null
          branch_id?: string | null
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          leader_member_id?: string | null
          location?: string | null
          meeting_day?: string | null
          meeting_time?: string | null
          name?: string
          organization_id?: string
          updated_at?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "groups_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_leader_member_id_fkey"
            columns: ["leader_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id"]
          },
        ]
      }
      intake_forms: {
        Row: {
          branch_id: string | null
          closes_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          form_type: string
          id: string
          is_published: boolean
          organization_id: string
          questions: NonNullable<Json>
          slug: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          closes_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          form_type: string
          id?: string
          is_published?: boolean
          organization_id: string
          questions?: NonNullable<Json>
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          closes_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          form_type?: string
          id?: string
          is_published?: boolean
          organization_id?: string
          questions?: NonNullable<Json>
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "intake_forms_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_forms_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_forms_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      intake_submissions: {
        Row: {
          answers: NonNullable<Json>
          area: string | null
          created_at: string
          email: string | null
          first_name: string
          form_id: string
          gender: string | null
          heard_about: string | null
          id: string
          last_name: string
          member_id: string | null
          organization_id: string
          phone: string | null
          prayer_request: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          area?: string | null
          created_at?: string
          email?: string | null
          first_name: string
          form_id: string
          gender?: string | null
          heard_about?: string | null
          id?: string
          last_name: string
          member_id?: string | null
          organization_id: string
          phone?: string | null
          prayer_request?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: string
        }
        Update: {
          answers?: NonNullable<Json>
          area?: string | null
          created_at?: string
          email?: string | null
          first_name?: string
          form_id?: string
          gender?: string | null
          heard_about?: string | null
          id?: string
          last_name?: string
          member_id?: string | null
          organization_id?: string
          phone?: string | null
          prayer_request?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "intake_submissions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "intake_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_submissions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_submissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      job_schedules: {
        Row: {
          active: boolean
          created_at: string
          key: string
          kind: string
          last_run_for: string | null
          local_time: string
          organization_id: string | null
          payload: NonNullable<Json>
          timezone: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          key: string
          kind: string
          last_run_for?: string | null
          local_time: string
          organization_id?: string | null
          payload?: NonNullable<Json>
          timezone?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          key?: string
          kind?: string
          last_run_for?: string | null
          local_time?: string
          organization_id?: string | null
          payload?: NonNullable<Json>
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_schedules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          attempts: number
          created_at: string
          dedupe_key: string | null
          finished_at: string | null
          id: string
          kind: string
          last_error: string | null
          locked_until: string | null
          max_attempts: number
          organization_id: string | null
          payload: NonNullable<Json>
          result: Json | null
          run_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          dedupe_key?: string | null
          finished_at?: string | null
          id?: string
          kind: string
          last_error?: string | null
          locked_until?: string | null
          max_attempts?: number
          organization_id?: string | null
          payload?: NonNullable<Json>
          result?: Json | null
          run_at?: string
          status?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          dedupe_key?: string | null
          finished_at?: string | null
          id?: string
          kind?: string
          last_error?: string | null
          locked_until?: string | null
          max_attempts?: number
          organization_id?: string | null
          payload?: NonNullable<Json>
          result?: Json | null
          run_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      member_milestones: {
        Row: {
          achieved_on: string | null
          created_at: string
          kind: string
          member_id: string
          recorded_by_profile_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          achieved_on?: string | null
          created_at?: string
          kind: string
          member_id: string
          recorded_by_profile_id?: string | null
          updated_at?: string
        }
        Update: {
          achieved_on?: string | null
          created_at?: string
          kind?: string
          member_id?: string
          recorded_by_profile_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_milestones_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_milestones_recorded_by_fkey"
            columns: ["recorded_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      member_pastoral_notes: {
        Row: {
          created_at: string
          member_id: string
          notes: string
          updated_at: string
          updated_by_profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          member_id: string
          notes: string
          updated_at?: string
          updated_by_profile_id?: string | null
        }
        Update: {
          created_at?: string
          member_id?: string
          notes?: string
          updated_at?: string
          updated_by_profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_pastoral_notes_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_pastoral_notes_updated_by_fkey"
            columns: ["updated_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          address_line_1: string | null
          address_line_2: string | null
          branch_id: string | null
          city: string | null
          country: string | null
          created_at: string
          date_of_birth: string | null
          email: string | null
          email_opt_in: boolean
          first_name: string
          id: string
          join_date: string | null
          last_name: string
          membership_status: Database["public"]["Enums"]["member_status"]
          organization_id: string
          phone: string | null
          photo_document_id: string | null
          postal_code: string | null
          preferred_name: string | null
          region: string | null
          self_updated_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_line_1?: string | null
          address_line_2?: string | null
          branch_id?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          email_opt_in?: boolean
          first_name: string
          id?: string
          join_date?: string | null
          last_name: string
          membership_status?: Database["public"]["Enums"]["member_status"]
          organization_id: string
          phone?: string | null
          photo_document_id?: string | null
          postal_code?: string | null
          preferred_name?: string | null
          region?: string | null
          self_updated_at?: string | null
          updated_at?: string
        }
        Update: {
          address_line_1?: string | null
          address_line_2?: string | null
          branch_id?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          email_opt_in?: boolean
          first_name?: string
          id?: string
          join_date?: string | null
          last_name?: string
          membership_status?: Database["public"]["Enums"]["member_status"]
          organization_id?: string
          phone?: string | null
          photo_document_id?: string | null
          postal_code?: string | null
          preferred_name?: string | null
          region?: string | null
          self_updated_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "members_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_photo_document_id_fkey"
            columns: ["photo_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          body_text: string
          category: string
          created_at: string
          description: string | null
          html: string
          id: string
          key: string
          organization_id: string | null
          subject: string
          updated_at: string
          updated_by_profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          body_text: string
          category?: string
          created_at?: string
          description?: string | null
          html: string
          id?: string
          key: string
          organization_id?: string | null
          subject: string
          updated_at?: string
          updated_by_profile_id?: string | null
        }
        Update: {
          body_text?: string
          category?: string
          created_at?: string
          description?: string | null
          html?: string
          id?: string
          key?: string
          organization_id?: string | null
          subject?: string
          updated_at?: string
          updated_by_profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_templates_updated_by_profile_id_fkey"
            columns: ["updated_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_jobs: {
        Row: {
          attempts: number
          body: string
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at: string
          error_message: string | null
          failed_at: string | null
          id: string
          idempotency_key: string
          locked_at: string | null
          organization_id: string
          payload: NonNullable<Json>
          recipient_email: string | null
          recipient_member_id: string | null
          scheduled_for: string
          sent_at: string | null
          status: Database["public"]["Enums"]["notification_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          body: string
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          error_message?: string | null
          failed_at?: string | null
          id?: string
          idempotency_key: string
          locked_at?: string | null
          organization_id: string
          payload?: NonNullable<Json>
          recipient_email?: string | null
          recipient_member_id?: string | null
          scheduled_for?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["notification_status"]
          title: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          body?: string
          channel?: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          error_message?: string | null
          failed_at?: string | null
          id?: string
          idempotency_key?: string
          locked_at?: string | null
          organization_id?: string
          payload?: NonNullable<Json>
          recipient_email?: string | null
          recipient_member_id?: string | null
          scheduled_for?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["notification_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_jobs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_jobs_recipient_member_id_fkey"
            columns: ["recipient_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          category: string
          enabled: boolean
          profile_id: string
          remind_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          enabled?: boolean
          profile_id: string
          remind_at?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          enabled?: boolean
          profile_id?: string
          remind_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_schedules: {
        Row: {
          created_at: string
          created_by_profile_id: string | null
          cron_expression: string
          id: string
          is_enabled: boolean
          organization_id: string
          schedule_cron_task_uid: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_profile_id?: string | null
          cron_expression?: string
          id?: string
          is_enabled?: boolean
          organization_id: string
          schedule_cron_task_uid?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by_profile_id?: string | null
          cron_expression?: string
          id?: string
          is_enabled?: boolean
          organization_id?: string
          schedule_cron_task_uid?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_schedules_created_by_profile_id_fkey"
            columns: ["created_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_schedules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          broadcast_id: string | null
          category: string
          created_at: string
          devotional_date: string | null
          id: string
          is_read: boolean
          member_id: string | null
          notification_job_id: string | null
          organization_id: string
          profile_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          broadcast_id?: string | null
          category: string
          created_at?: string
          devotional_date?: string | null
          id?: string
          is_read?: boolean
          member_id?: string | null
          notification_job_id?: string | null
          organization_id: string
          profile_id?: string | null
          title: string
        }
        Update: {
          body?: string
          broadcast_id?: string | null
          category?: string
          created_at?: string
          devotional_date?: string | null
          id?: string
          is_read?: boolean
          member_id?: string | null
          notification_job_id?: string | null
          organization_id?: string
          profile_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_broadcast_id_fkey"
            columns: ["broadcast_id"]
            isOneToOne: false
            referencedRelation: "broadcasts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_notification_job_id_fkey"
            columns: ["notification_job_id"]
            isOneToOne: true
            referencedRelation: "notification_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          currency: string
          email: string | null
          id: string
          legal_name: string | null
          logo_document_id: string | null
          name: string
          phone: string | null
          signup_default: boolean
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          email?: string | null
          id?: string
          legal_name?: string | null
          logo_document_id?: string | null
          name: string
          phone?: string | null
          signup_default?: boolean
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          email?: string | null
          id?: string
          legal_name?: string | null
          logo_document_id?: string | null
          name?: string
          phone?: string | null
          signup_default?: boolean
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_logo_document_id_fkey"
            columns: ["logo_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      prayer_requests: {
        Row: {
          answered_note: string | null
          body: string
          branch_id: string | null
          created_at: string
          escalated_at: string | null
          escalated_by_profile_id: string | null
          escalation_note: string | null
          id: string
          member_id: string | null
          organization_id: string
          profile_id: string
          share_with_leader: boolean
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answered_note?: string | null
          body: string
          branch_id?: string | null
          created_at?: string
          escalated_at?: string | null
          escalated_by_profile_id?: string | null
          escalation_note?: string | null
          id?: string
          member_id?: string | null
          organization_id: string
          profile_id: string
          share_with_leader?: boolean
          status?: string
          updated_at?: string
        }
        Update: {
          answered_note?: string | null
          body?: string
          branch_id?: string | null
          created_at?: string
          escalated_at?: string | null
          escalated_by_profile_id?: string | null
          escalation_note?: string | null
          id?: string
          member_id?: string | null
          organization_id?: string
          profile_id?: string
          share_with_leader?: boolean
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "prayer_requests_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prayer_requests_escalated_by_profile_id_fkey"
            columns: ["escalated_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prayer_requests_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prayer_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prayer_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          member_id: string | null
          open_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          member_id?: string | null
          open_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          member_id?: string | null
          open_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      program_enrollments: {
        Row: {
          completed_at: string | null
          enrolled_at: string
          id: string
          member_id: string
          program_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          enrolled_at?: string
          id?: string
          member_id: string
          program_id: string
          status?: string
        }
        Update: {
          completed_at?: string | null
          enrolled_at?: string
          id?: string
          member_id?: string
          program_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "program_enrollments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_enrollments_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      programs: {
        Row: {
          branch_id: string | null
          capacity: number | null
          category: string
          created_at: string
          description: string | null
          end_date: string | null
          id: string
          is_active: boolean
          leader_member_id: string | null
          name: string
          organization_id: string
          start_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          capacity?: number | null
          category?: string
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          is_active?: boolean
          leader_member_id?: string | null
          name: string
          organization_id: string
          start_date?: string | null
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          capacity?: number | null
          category?: string
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          is_active?: boolean
          leader_member_id?: string | null
          name?: string
          organization_id?: string
          start_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "programs_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "programs_leader_member_id_fkey"
            columns: ["leader_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "programs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      push_deliveries: {
        Row: {
          attempts: number
          broadcast_id: string
          status: string
          status_code: number | null
          subscription_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          broadcast_id: string
          status?: string
          status_code?: number | null
          subscription_id: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          broadcast_id?: string
          status?: string
          status_code?: number | null
          subscription_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_deliveries_broadcast_id_fkey"
            columns: ["broadcast_id"]
            isOneToOne: false
            referencedRelation: "broadcasts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_deliveries_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "push_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          failures: number
          id: string
          last_used_at: string | null
          p256dh: string
          session_id: string | null
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          failures?: number
          id?: string
          last_used_at?: string | null
          p256dh: string
          session_id?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          failures?: number
          id?: string
          last_used_at?: string | null
          p256dh?: string
          session_id?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      sermon_positions: {
        Row: {
          duration_seconds: number | null
          finished: boolean
          position_seconds: number
          profile_id: string
          sermon_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          duration_seconds?: number | null
          finished?: boolean
          position_seconds: number
          profile_id: string
          sermon_id: string
          updated_at?: string
        }
        Update: {
          duration_seconds?: number | null
          finished?: boolean
          position_seconds?: number
          profile_id?: string
          sermon_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sermon_positions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sermon_positions_sermon_id_fkey"
            columns: ["sermon_id"]
            isOneToOne: false
            referencedRelation: "sermons"
            referencedColumns: ["id"]
          },
        ]
      }
      sermons: {
        Row: {
          branch_id: string | null
          created_at: string
          created_by_profile_id: string | null
          description: string | null
          duration_seconds: number | null
          id: string
          organization_id: string
          preached_on: string | null
          provider: string
          published_at: string | null
          series: string | null
          speaker: string | null
          status: string
          tags: string[]
          title: string
          updated_at: string
          video_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          created_by_profile_id?: string | null
          description?: string | null
          duration_seconds?: number | null
          id?: string
          organization_id: string
          preached_on?: string | null
          provider?: string
          published_at?: string | null
          series?: string | null
          speaker?: string | null
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
          video_id: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          created_by_profile_id?: string | null
          description?: string | null
          duration_seconds?: number | null
          id?: string
          organization_id?: string
          preached_on?: string | null
          provider?: string
          published_at?: string | null
          series?: string | null
          speaker?: string | null
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sermons_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sermons_created_by_profile_id_fkey"
            columns: ["created_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sermons_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      step_up_codes: {
        Row: {
          attempts: number
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          session_id: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          session_id: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          session_id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      step_ups: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          method: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          method: string
          session_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          method?: string
          session_id?: string
          user_id?: string
        }
        Relationships: []
      }
      study_items: {
        Row: {
          anchor: string | null
          color: string | null
          deleted: boolean
          devotional_date: string
          edited_at: string
          id: string
          kind: string
          note: string | null
          profile_id: string
          quote: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          anchor?: string | null
          color?: string | null
          deleted?: boolean
          devotional_date: string
          edited_at: string
          id: string
          kind: string
          note?: string | null
          profile_id: string
          quote?: string | null
          version?: number
        }
        Update: {
          anchor?: string | null
          color?: string | null
          deleted?: boolean
          devotional_date?: string
          edited_at?: string
          id?: string
          kind?: string
          note?: string | null
          profile_id?: string
          quote?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "study_items_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      uploads: {
        Row: {
          byte_size: number
          content_type: string
          created_at: string
          deleted_at: string | null
          id: string
          object_key: string
          organization_id: string
          owner_profile_id: string
          purpose: string
          ready_at: string | null
          status: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          content_type: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          object_key: string
          organization_id: string
          owner_profile_id: string
          purpose: string
          ready_at?: string | null
          status?: string
          visibility: string
        }
        Update: {
          byte_size?: number
          content_type?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          object_key?: string
          organization_id?: string
          owner_profile_id?: string
          purpose?: string
          ready_at?: string | null
          status?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "uploads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uploads_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          profile_id: string
          role: Database["public"]["Enums"]["church_role"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          profile_id: string
          role: Database["public"]["Enums"]["church_role"]
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          profile_id?: string
          role?: Database["public"]["Enums"]["church_role"]
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      zones: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          is_active: boolean
          leader_member_id: string | null
          name: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          leader_member_id?: string | null
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          leader_member_id?: string | null
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "zones_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zones_leader_member_id_fkey"
            columns: ["leader_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zones_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_devotional_to_library: { Args: { p_id: string }; Returns: string }
      add_forum_comment: {
        Args: {
          p_body: string
          p_id: string
          p_parent_id?: string
          p_post_id: string
        }
        Returns: Json
      }
      analytics_archive_done: {
        Args: {
          p_bytes: number
          p_day: string
          p_first_id: number
          p_key: string
          p_last_id: number
          p_today?: string
        }
        Returns: number
      }
      analytics_archive_next: {
        Args: { p_limit?: number; p_today?: string }
        Returns: Json
      }
      begin_upload: {
        Args: {
          p_byte_size: number
          p_content_type: string
          p_organization_id?: string
          p_purpose: string
        }
        Returns: Json
      }
      bible_book: {
        Args: { p_book: string; p_translation: string }
        Returns: Json
      }
      bible_passage: {
        Args: {
          p_book: string
          p_chapter: number
          p_chapter_end?: number
          p_translation: string
          p_verse_end?: number
          p_verse_start?: number
        }
        Returns: {
          book: string
          chapter: number
          text: string
          verse: number
        }[]
      }
      cancel_broadcast: { Args: { p_broadcast_id: string }; Returns: boolean }
      claim_jobs: {
        Args: { p_lease_seconds?: number; p_limit?: number }
        Returns: {
          attempts: number
          created_at: string
          dedupe_key: string | null
          finished_at: string | null
          id: string
          kind: string
          last_error: string | null
          locked_until: string | null
          max_attempts: number
          organization_id: string | null
          payload: NonNullable<Json>
          result: Json | null
          run_at: string
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_member_record: { Args: Record<PropertyKey, never>; Returns: Json }
      complete_broadcast: { Args: { p_broadcast_id: string }; Returns: string }
      covers_all_branches: {
        Args: { p_organization_id: string }
        Returns: boolean
      }
      create_forum_post: {
        Args: {
          p_body: string
          p_id: string
          p_image_ids?: string[]
          p_link_url?: string
          p_tag_id: string
        }
        Returns: Json
      }
      current_campaigns: { Args: { p_organization_id?: string }; Returns: Json }
      delete_campaign: { Args: { p_id: string }; Returns: boolean }
      delete_forum_comment: { Args: { p_id: string }; Returns: boolean }
      delete_forum_post: { Args: { p_id: string }; Returns: boolean }
      delete_my_prayer_request: { Args: { p_id: string }; Returns: boolean }
      edit_forum_comment: {
        Args: { p_body: string; p_id: string }
        Returns: Json
      }
      edit_forum_post: {
        Args: {
          p_body: string
          p_id: string
          p_image_ids?: string[]
          p_link_url?: string
          p_tag_id?: string
        }
        Returns: Json
      }
      enqueue_job: {
        Args: {
          p_dedupe_key?: string
          p_kind: string
          p_max_attempts?: number
          p_organization_id?: string
          p_payload?: Json
          p_run_at?: string
        }
        Returns: string
      }
      escalate_prayer_request: {
        Args: { p_id: string; p_note?: string }
        Returns: boolean
      }
      finish_devotional: {
        Args: { p_at?: string; p_devotional_id: string }
        Returns: Json
      }
      finish_job: {
        Args: {
          p_error?: string
          p_id: string
          p_ok: boolean
          p_result?: Json
          p_retry?: boolean
        }
        Returns: string
      }
      finish_upload: { Args: { p_upload_id: string }; Returns: boolean }
      forum_feed: {
        Args: {
          p_before?: string
          p_before_id?: string
          p_limit?: number
          p_organization_id?: string
          p_tag_id?: string
        }
        Returns: Json
      }
      forum_post: { Args: { p_post_id: string }; Returns: Json }
      forum_queue: { Args: { p_organization_id?: string }; Returns: Json }
      home_pinned: {
        Args: { p_limit?: number }
        Returns: {
          audience_type: string
          body: string
          branch_id: string
          id: string
          pinned_until: string
          publish_at: string
          title: string
        }[]
      }
      issue_step_up_code: {
        Args: { p_session_id: string; p_user_id: string }
        Returns: string
      }
      kpi_daily: {
        Args: { p_from: string; p_organization_id: string; p_to: string }
        Returns: {
          active_people: number
          admin_page_views: number
          app_opens: number
          day: string
          devotional_readers: number
          devotionals_finished: number
          devotionals_opened: number
          installs: number
          unexpected_signouts: number
        }[]
      }
      kpi_snapshot: { Args: { p_organization_id: string }; Returns: Json }
      log_event: {
        Args: {
          p_action: string
          p_actor_profile_id?: string
          p_metadata?: Json
          p_organization_id: string
          p_resource_id?: string
          p_resource_type: string
        }
        Returns: string
      }
      moderate_forum_comment: {
        Args: { p_action: string; p_comment_id: string; p_reason?: string }
        Returns: string
      }
      moderate_forum_post: {
        Args: { p_action: string; p_post_id: string; p_reason?: string }
        Returns: string
      }
      mute_forum_member: {
        Args: { p_profile_id: string; p_reason?: string; p_until?: string }
        Returns: boolean
      }
      my_reading_streak: { Args: Record<PropertyKey, never>; Returns: Json }
      past_campaigns: {
        Args: {
          p_before?: string
          p_before_id?: string
          p_limit?: number
          p_organization_id?: string
          p_query?: string
        }
        Returns: Json
      }
      pastoral_prayer_requests: {
        Args: {
          p_before?: string
          p_limit?: number
          p_organization_id?: string
          p_status?: string
        }
        Returns: Json
      }
      prepare_broadcast: { Args: { p_broadcast_id: string }; Returns: Json }
      prepare_devotional_pushes: { Args: { p_job_id: string }; Returns: Json }
      public_intake_form: { Args: { p_slug: string }; Returns: Json }
      push_public_key: { Args: Record<PropertyKey, never>; Returns: string }
      record_devotional_push: {
        Args: {
          p_job_id: string
          p_status_code: number
          p_subscription_id: string
        }
        Returns: string
      }
      record_push: {
        Args: {
          p_broadcast_id: string
          p_status_code: number
          p_subscription_id: string
        }
        Returns: string
      }
      remove_staff_role: {
        Args: { p_organization_id?: string; p_profile_id: string }
        Returns: undefined
      }
      remove_upload: { Args: { p_upload_id: string }; Returns: Json }
      report_forum_content: {
        Args: {
          p_comment_id?: string
          p_note?: string
          p_post_id: string
          p_reason: string
        }
        Returns: string
      }
      resolve_forum_report: {
        Args: { p_outcome?: string; p_report_id: string }
        Returns: boolean
      }
      revoke_device: {
        Args: { p_device_id: string; p_organization_id?: string }
        Returns: boolean
      }
      revoke_sessions: { Args: { p_profile_id: string }; Returns: number }
      run_housekeeping: { Args: Record<PropertyKey, never>; Returns: Json }
      save_campaign: {
        Args: {
          p_banner_upload_id?: string
          p_description?: string
          p_ends_on: string
          p_id: string
          p_organization_id?: string
          p_posting_mode?: string
          p_starts_on: string
          p_title: string
        }
        Returns: string
      }
      save_push_subscription: {
        Args: {
          p_auth: string
          p_endpoint: string
          p_p256dh: string
          p_user_agent?: string
        }
        Returns: string
      }
      save_sermon_position: {
        Args: {
          p_duration_seconds?: number
          p_position_seconds: number
          p_sermon_id: string
        }
        Returns: boolean
      }
      set_branch_access: {
        Args: {
          p_branch_ids: string[]
          p_organization_id?: string
          p_profile_id: string
        }
        Returns: undefined
      }
      set_devotional_reminder_time: {
        Args: { p_time: string }
        Returns: undefined
      }
      set_forum_reaction: {
        Args: { p_kind: string; p_on?: boolean; p_post_id: string }
        Returns: Json
      }
      set_notification_preference: {
        Args: { p_category: string; p_enabled: boolean }
        Returns: undefined
      }
      set_staff_role: {
        Args: {
          p_organization_id?: string
          p_profile_id: string
          p_role: Database["public"]["Enums"]["church_role"]
        }
        Returns: undefined
      }
      sign_out_device: { Args: { p_device_id: string }; Returns: boolean }
      step_up_status: { Args: Record<PropertyKey, never>; Returns: Json }
      submit_contact_message: {
        Args: { p_email: string; p_message: string; p_name: string }
        Returns: boolean
      }
      submit_intake: {
        Args: { p_entry: Json; p_slug: string }
        Returns: boolean
      }
      submit_prayer_request: {
        Args: { p_body: string; p_id: string; p_share_with_leader?: boolean }
        Returns: string
      }
      sync_study_items: {
        Args: { p_items?: Json; p_since?: number }
        Returns: Json
      }
      touch_device: {
        Args: { p_label?: string; p_user_agent?: string }
        Returns: string
      }
      track_events: {
        Args: { p_events: Json; p_source?: string }
        Returns: number
      }
      unmute_forum_member: { Args: { p_profile_id: string }; Returns: boolean }
      update_my_member_details: {
        Args: {
          p_address_line_1: string
          p_city: string
          p_country: string
          p_date_of_birth: string
          p_email_opt_in: boolean
          p_first_name: string
          p_last_name: string
          p_phone: string
          p_preferred_name: string
          p_region: string
        }
        Returns: boolean
      }
      update_my_prayer_request: {
        Args: {
          p_answered_note?: string
          p_id: string
          p_share_with_leader?: boolean
          p_status?: string
        }
        Returns: boolean
      }
      verify_step_up_code: { Args: { p_code: string }; Returns: boolean }
    }
    Enums: {
      attendance_status: "present" | "absent" | "excused" | "guest"
      church_role:
        | "super_admin"
        | "pastor"
        | "administrator"
        | "finance_officer"
        | "member"
      event_rsvp_status: "pending" | "going" | "not_going" | "waitlist"
      giving_type: "tithe" | "offering" | "donation" | "pledge" | "other"
      member_status:
        | "visitor"
        | "active"
        | "inactive"
        | "transferred"
        | "deceased"
      notification_channel: "in_app" | "email"
      notification_status:
        | "queued"
        | "processing"
        | "sent"
        | "failed"
        | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      attendance_status: ["present", "absent", "excused", "guest"],
      church_role: [
        "super_admin",
        "pastor",
        "administrator",
        "finance_officer",
        "member",
      ],
      event_rsvp_status: ["pending", "going", "not_going", "waitlist"],
      giving_type: ["tithe", "offering", "donation", "pledge", "other"],
      member_status: [
        "visitor",
        "active",
        "inactive",
        "transferred",
        "deceased",
      ],
      notification_channel: ["in_app", "email"],
      notification_status: [
        "queued",
        "processing",
        "sent",
        "failed",
        "cancelled",
      ],
    },
  },
} as const
