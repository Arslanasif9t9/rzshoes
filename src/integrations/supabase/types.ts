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
      categories: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          image_url: string | null
          name: string
          order_id: string
          product_id: string | null
          quantity: number
          size: string
          sku: string
          unit_price: number
        }
        Insert: {
          created_at?: string
          id?: string
          image_url?: string | null
          name: string
          order_id: string
          product_id?: string | null
          quantity: number
          size?: string
          sku: string
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string | null
          name?: string
          order_id?: string
          product_id?: string | null
          quantity?: number
          size?: string
          sku?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address: string
          admin_note: string
          city: string
          coupon_code: string
          courier: string
          created_at: string
          customer_name: string
          delivery_fee: number
          discount: number
          discount_label: string
          id: string
          notes: string
          order_number: string
          payment_method: string
          phone: string
          phone_digits: string | null
          status: Database["public"]["Enums"]["order_status"]
          stock_taken: boolean
          subtotal: number
          total: number
          tracking_number: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          address: string
          admin_note?: string
          city: string
          coupon_code?: string
          courier?: string
          created_at?: string
          customer_name: string
          delivery_fee?: number
          discount?: number
          discount_label?: string
          id?: string
          notes?: string
          order_number?: string
          payment_method?: string
          phone: string
          status?: Database["public"]["Enums"]["order_status"]
          stock_taken?: boolean
          subtotal: number
          total: number
          tracking_number?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          address?: string
          admin_note?: string
          city?: string
          coupon_code?: string
          courier?: string
          created_at?: string
          customer_name?: string
          delivery_fee?: number
          discount?: number
          discount_label?: string
          id?: string
          notes?: string
          order_number?: string
          payment_method?: string
          phone?: string
          status?: Database["public"]["Enums"]["order_status"]
          stock_taken?: boolean
          subtotal?: number
          total?: number
          tracking_number?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      order_status_history: {
        Row: { created_at: string; id: string; order_id: string; status: Database["public"]["Enums"]["order_status"] }
        Insert: { created_at?: string; id?: string; order_id: string; status: Database["public"]["Enums"]["order_status"] }
        Update: { created_at?: string; id?: string; order_id?: string; status?: Database["public"]["Enums"]["order_status"] }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: { address: string; city: string; full_name: string; phone: string; updated_at: string; user_id: string }
        Insert: { address?: string; city?: string; full_name?: string; phone?: string; updated_at?: string; user_id: string }
        Update: { address?: string; city?: string; full_name?: string; phone?: string; updated_at?: string; user_id?: string }
        Relationships: []
      }
      product_images: {
        Row: {
          alt_text: string
          created_at: string
          id: string
          image_url: string
          product_id: string
          sort_order: number
          storage_path: string | null
        }
        Insert: {
          alt_text?: string
          created_at?: string
          id?: string
          image_url: string
          product_id: string
          sort_order?: number
          storage_path?: string | null
        }
        Update: {
          alt_text?: string
          created_at?: string
          id?: string
          image_url?: string
          product_id?: string
          sort_order?: number
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category_id: string | null
          colors: string[]
          created_at: string
          description: string
          id: string
          is_best_seller: boolean
          is_featured: boolean
          is_new: boolean
          is_published: boolean
          name: string
          price: number
          sale_price: number | null
          seo_description: string | null
          seo_title: string | null
          sizes: string[]
          sku: string
          slug: string
          stock_quantity: number
          updated_at: string
        }
        Insert: {
          category_id?: string | null
          colors?: string[]
          created_at?: string
          description?: string
          id?: string
          is_best_seller?: boolean
          is_featured?: boolean
          is_new?: boolean
          is_published?: boolean
          name: string
          price: number
          sale_price?: number | null
          seo_description?: string | null
          seo_title?: string | null
          sizes?: string[]
          sku: string
          slug: string
          stock_quantity?: number
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          colors?: string[]
          created_at?: string
          description?: string
          id?: string
          is_best_seller?: boolean
          is_featured?: boolean
          is_new?: boolean
          is_published?: boolean
          name?: string
          price?: number
          sale_price?: number | null
          seo_description?: string | null
          seo_title?: string | null
          sizes?: string[]
          sku?: string
          slug?: string
          stock_quantity?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      store_settings: {
        Row: {
          announcement_enabled: boolean
          announcement_text: string
          chat_away_message: string
          chat_enabled: boolean
          chat_greeting: string
          chat_quick_replies: string
          contact_email: string
          contact_number: string
          delivery_estimate: string
          delivery_fee: number
          free_delivery_threshold: number | null
          id: number
          social_facebook: string
          social_instagram: string
          social_tiktok: string
          store_address: string
          updated_at: string
        }
        Insert: {
          announcement_enabled?: boolean
          announcement_text?: string
          chat_away_message?: string
          chat_enabled?: boolean
          chat_greeting?: string
          chat_quick_replies?: string
          contact_email?: string
          contact_number?: string
          delivery_estimate?: string
          delivery_fee?: number
          free_delivery_threshold?: number | null
          id?: number
          social_facebook?: string
          social_instagram?: string
          social_tiktok?: string
          store_address?: string
          updated_at?: string
        }
        Update: {
          announcement_enabled?: boolean
          announcement_text?: string
          chat_away_message?: string
          chat_enabled?: boolean
          chat_greeting?: string
          chat_quick_replies?: string
          contact_email?: string
          contact_number?: string
          delivery_estimate?: string
          delivery_fee?: number
          free_delivery_threshold?: number | null
          id?: number
          social_facebook?: string
          social_instagram?: string
          social_tiktok?: string
          store_address?: string
          updated_at?: string
        }
        Relationships: []
      }
      order_messages: {
        Row: { body: string; created_at: string; id: string; order_id: string }
        Insert: { body: string; created_at?: string; id?: string; order_id: string }
        Update: { body?: string; created_at?: string; id?: string; order_id?: string }
        Relationships: [
          { foreignKeyName: "order_messages_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
        ]
      }
      coupons: {
        Row: { code: string; created_at: string; ends_at: string | null; id: string; is_active: boolean; kind: string; max_discount: number | null; min_order: number; note: string; owner_user_id: string | null; per_customer_limit: number; starts_at: string | null; usage_limit: number | null; value: number }
        Insert: { code: string; created_at?: string; ends_at?: string | null; id?: string; is_active?: boolean; kind: string; max_discount?: number | null; min_order?: number; note?: string; owner_user_id?: string | null; per_customer_limit?: number; starts_at?: string | null; usage_limit?: number | null; value?: number }
        Update: { code?: string; created_at?: string; ends_at?: string | null; id?: string; is_active?: boolean; kind?: string; max_discount?: number | null; min_order?: number; note?: string; owner_user_id?: string | null; per_customer_limit?: number; starts_at?: string | null; usage_limit?: number | null; value?: number }
        Relationships: []
      }
      loyalty_tiers: {
        Row: { color: string; created_at: string; id: string; is_active: boolean; min_orders: number; name: string; reward_kind: string; reward_value: number }
        Insert: { color?: string; created_at?: string; id?: string; is_active?: boolean; min_orders: number; name: string; reward_kind?: string; reward_value?: number }
        Update: { color?: string; created_at?: string; id?: string; is_active?: boolean; min_orders?: number; name?: string; reward_kind?: string; reward_value?: number }
        Relationships: []
      }
      marketing_settings: {
        Row: { id: number; loyalty_enabled: boolean; referral_enabled: boolean; referral_friend_amount: number; referral_reward_amount: number; updated_at: string; welcome_amount: number; welcome_enabled: boolean; welcome_min_order: number }
        Insert: { id?: number; loyalty_enabled?: boolean; referral_enabled?: boolean; referral_friend_amount?: number; referral_reward_amount?: number; updated_at?: string; welcome_amount?: number; welcome_enabled?: boolean; welcome_min_order?: number }
        Update: { id?: number; loyalty_enabled?: boolean; referral_enabled?: boolean; referral_friend_amount?: number; referral_reward_amount?: number; updated_at?: string; welcome_amount?: number; welcome_enabled?: boolean; welcome_min_order?: number }
        Relationships: []
      }
      referral_codes: {
        Row: { code: string; created_at: string; user_id: string }
        Insert: { code: string; created_at?: string; user_id: string }
        Update: { code?: string; created_at?: string; user_id?: string }
        Relationships: []
      }
      referrals: {
        Row: { code: string; created_at: string; id: string; order_id: string; referrer_user_id: string; status: string }
        Insert: { code: string; created_at?: string; id?: string; order_id: string; referrer_user_id: string; status?: string }
        Update: { code?: string; created_at?: string; id?: string; order_id?: string; referrer_user_id?: string; status?: string }
        Relationships: []
      }
      ai_settings: {
        Row: { daily_cap: number; down: boolean; down_at: string | null; down_reason: string; enabled: boolean; extra_instructions: string; hours_end: string; hours_start: string; id: number; max_per_minute: number; max_replies_per_chat: number; min_delay_seconds: number; model: string; pause_hours: number; scope: string; slow_minutes: number; timing: string; updated_at: string }
        Insert: { daily_cap?: number; down?: boolean; down_at?: string | null; down_reason?: string; enabled?: boolean; extra_instructions?: string; hours_end?: string; hours_start?: string; id?: number; max_per_minute?: number; max_replies_per_chat?: number; min_delay_seconds?: number; model?: string; pause_hours?: number; scope?: string; slow_minutes?: number; timing?: string; updated_at?: string }
        Update: { daily_cap?: number; down?: boolean; down_at?: string | null; down_reason?: string; enabled?: boolean; extra_instructions?: string; hours_end?: string; hours_start?: string; id?: number; max_per_minute?: number; max_replies_per_chat?: number; min_delay_seconds?: number; model?: string; pause_hours?: number; scope?: string; slow_minutes?: number; timing?: string; updated_at?: string }
        Relationships: []
      }
      ai_keys: {
        Row: { api_key: string; cooldown_until: string | null; created_at: string; id: string; is_active: boolean; key_hint: string | null; label: string; last_error: string; last_ok_at: string | null; last_used_at: string | null; priority: number; status: string; uses_day: string | null; uses_today: number }
        Insert: { api_key: string; cooldown_until?: string | null; created_at?: string; id?: string; is_active?: boolean; label: string; last_error?: string; last_ok_at?: string | null; last_used_at?: string | null; priority?: number; status?: string; uses_day?: string | null; uses_today?: number }
        Update: { api_key?: string; cooldown_until?: string | null; created_at?: string; id?: string; is_active?: boolean; label?: string; last_error?: string; last_ok_at?: string | null; last_used_at?: string | null; priority?: number; status?: string; uses_day?: string | null; uses_today?: number }
        Relationships: []
      }
      ai_phone_rules: {
        Row: { created_at: string; mode: string; phone_digits: string }
        Insert: { created_at?: string; mode: string; phone_digits: string }
        Update: { created_at?: string; mode?: string; phone_digits?: string }
        Relationships: []
      }
      support_chats: {
        Row: { admin_read_at: string | null; ai_mode: string; ai_paused_until: string | null; ai_replies: number; ai_typing_until: string | null; needs_human: boolean; blocked: boolean; created_at: string; customer_name: string; customer_read_at: string | null; id: string; last_message_at: string; last_sender: string; order_number: string; phone: string; phone_digits: string | null; product_name: string; product_sku: string; status: string; token: string; topic: string; unread_admin: number; unread_customer: number; user_id: string | null }
        Insert: { admin_read_at?: string | null; ai_mode?: string; ai_paused_until?: string | null; ai_replies?: number; ai_typing_until?: string | null; needs_human?: boolean; blocked?: boolean; created_at?: string; customer_name: string; customer_read_at?: string | null; id?: string; last_message_at?: string; last_sender?: string; order_number?: string; phone: string; product_name?: string; product_sku?: string; status?: string; token?: string; topic?: string; unread_admin?: number; unread_customer?: number; user_id?: string | null }
        Update: { admin_read_at?: string | null; ai_mode?: string; ai_paused_until?: string | null; ai_replies?: number; ai_typing_until?: string | null; needs_human?: boolean; blocked?: boolean; created_at?: string; customer_name?: string; customer_read_at?: string | null; id?: string; last_message_at?: string; last_sender?: string; order_number?: string; phone?: string; product_name?: string; product_sku?: string; status?: string; token?: string; topic?: string; unread_admin?: number; unread_customer?: number; user_id?: string | null }
        Relationships: []
      }
      support_messages: {
        Row: { body: string; chat_id: string; created_at: string; id: string; image_path: string; sender: string }
        Insert: { body?: string; chat_id: string; created_at?: string; id?: string; image_path?: string; sender: string }
        Update: { body?: string; chat_id?: string; created_at?: string; id?: string; image_path?: string; sender?: string }
        Relationships: [
          { foreignKeyName: "support_messages_chat_id_fkey"; columns: ["chat_id"]; isOneToOne: false; referencedRelation: "support_chats"; referencedColumns: ["id"] },
        ]
      }
      wishlist: {
        Row: { created_at: string; sku: string; user_id: string }
        Insert: { created_at?: string; sku: string; user_id: string }
        Update: { created_at?: string; sku?: string; user_id?: string }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      place_order: { Args: { _customer: Json; _items: Json; _coupon?: string | null }; Returns: string }
      quote_order: { Args: { _items: Json; _coupon?: string | null; _phone?: string | null }; Returns: Json }
      my_referral_code: { Args: Record<PropertyKey, never>; Returns: string }
      claim_order: { Args: { _number: string; _phone: string }; Returns: boolean }
      cancel_order: { Args: { _number: string; _phone?: string | null }; Returns: boolean }
      support_request_human: { Args: { _chat: string; _token: string | null }; Returns: undefined }
      support_start: { Args: { _name: string; _phone: string; _body: string; _topic?: string; _product_sku?: string; _product_name?: string; _order_number?: string; _image?: string }; Returns: Json }
      support_send: { Args: { _chat: string; _token: string | null; _body: string; _image?: string }; Returns: undefined }
      support_get: { Args: { _chat: string; _token: string | null; _mark?: boolean }; Returns: Json }
      track_order: { Args: { _number: string; _phone: string }; Returns: Json }
    }
    Enums: {
      app_role: "admin" | "user"
      order_status:
        | "pending"
        | "confirmed"
        | "shipped"
        | "delivered"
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
      app_role: ["admin", "user"],
      order_status: [
        "pending",
        "confirmed",
        "shipped",
        "delivered",
        "cancelled",
      ],
    },
  },
} as const
