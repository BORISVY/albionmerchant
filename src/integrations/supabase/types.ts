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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      builds: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          owner_name: string | null
          slots: Json
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          owner_name?: string | null
          slots?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          owner_name?: string | null
          slots?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      cities: {
        Row: {
          code: string
          crafting_bonus: string[] | null
          id: number
          is_black_market: boolean
          is_dangerous: boolean
          market_tax_rate: number
          name_pt: string
          refining_bonus: string | null
          sort_order: number
          transport_risk: Database["public"]["Enums"]["transport_risk"]
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          crafting_bonus?: string[] | null
          id?: number
          is_black_market?: boolean
          is_dangerous?: boolean
          market_tax_rate?: number
          name_pt: string
          refining_bonus?: string | null
          sort_order?: number
          transport_risk?: Database["public"]["Enums"]["transport_risk"]
          updated_by?: string | null
        }
        Update: {
          code?: string
          crafting_bonus?: string[] | null
          id?: number
          is_black_market?: boolean
          is_dangerous?: boolean
          market_tax_rate?: number
          name_pt?: string
          refining_bonus?: string | null
          sort_order?: number
          transport_risk?: Database["public"]["Enums"]["transport_risk"]
          updated_by?: string | null
        }
        Relationships: []
      }
      items: {
        Row: {
          category: string
          crafting_category: string | null
          created_at: string
          enchant: number
          icon_url: string | null
          id: number
          item_power: number | null
          max_quality: number | null
          name_pt: string
          shop_category: string | null
          shop_subcategory: string | null
          slot_type: string | null
          tier: number
          unique_name: string
          updated_by: string | null
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          crafting_category?: string | null
          created_at?: string
          enchant?: number
          icon_url?: string | null
          id?: number
          item_power?: number | null
          max_quality?: number | null
          name_pt: string
          shop_category?: string | null
          shop_subcategory?: string | null
          slot_type?: string | null
          tier?: number
          unique_name: string
          updated_by?: string | null
          weight?: number | null
        }
        Update: {
          category?: string
          crafting_category?: string | null
          created_at?: string
          enchant?: number
          icon_url?: string | null
          id?: number
          item_power?: number | null
          max_quality?: number | null
          name_pt?: string
          shop_category?: string | null
          shop_subcategory?: string | null
          slot_type?: string | null
          tier?: number
          unique_name?: string
          updated_by?: string | null
          weight?: number | null
        }
        Relationships: []
      }
      orders: {
        Row: {
          city_id: number
          closed_at: string | null
          cost_basis: number | null
          created_at: string
          created_by: string | null
          id: string
          item_id: number
          market_tax_percent: number
          notes: string | null
          qty: number
          quality: number
          realized_profit: number | null
          risk_level: Database["public"]["Enums"]["transport_risk"]
          setup_fee: number
          status: Database["public"]["Enums"]["order_status"]
          total: number | null
          transport_cost: number
          type: Database["public"]["Enums"]["order_type"]
          unit_price: number
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          city_id: number
          closed_at?: string | null
          cost_basis?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          item_id: number
          market_tax_percent?: number
          notes?: string | null
          qty: number
          quality?: number
          realized_profit?: number | null
          risk_level?: Database["public"]["Enums"]["transport_risk"]
          setup_fee?: number
          status?: Database["public"]["Enums"]["order_status"]
          total?: never
          transport_cost?: number
          type: Database["public"]["Enums"]["order_type"]
          unit_price: number
          updated_by?: string | null
        }
        Update: {
          city_id?: number
          closed_at?: string | null
          cost_basis?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          item_id?: number
          market_tax_percent?: number
          notes?: string | null
          qty?: number
          quality?: number
          realized_profit?: number | null
          risk_level?: Database["public"]["Enums"]["transport_risk"]
          setup_fee?: number
          status?: Database["public"]["Enums"]["order_status"]
          total?: never
          transport_cost?: number
          type?: Database["public"]["Enums"]["order_type"]
          unit_price?: number
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      price_alerts: {
        Row: {
          alert_type: string
          city_id: number
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          item_id: number
          quality: number
          target_price: number
          triggered_at: string | null
        }
        ComputedFields: never
        Insert: {
          alert_type: string
          city_id: number
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          item_id: number
          quality?: number
          target_price: number
          triggered_at?: string | null
        }
        Update: {
          alert_type?: string
          city_id?: number
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          item_id?: number
          quality?: number
          target_price?: number
          triggered_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "price_alerts_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_alerts_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      item_favorites: {
        Row: {
          created_at: string
          id: string
          item_id: number
          user_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: number
          user_name: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: number
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_favorites_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      price_history: {
        Row: {
          buy_price: number | null
          changed_by: string | null
          city_id: number
          id: number
          item_id: number
          quality: number
          sell_price: number | null
          ts: string
          volume: number | null
        }
        ComputedFields: never
        Insert: {
          buy_price?: number | null
          changed_by?: string | null
          city_id: number
          id?: number
          item_id: number
          quality?: number
          sell_price?: number | null
          ts?: string
          volume?: number | null
        }
        Update: {
          buy_price?: number | null
          changed_by?: string | null
          city_id?: number
          id?: number
          item_id?: number
          quality?: number
          sell_price?: number | null
          ts?: string
          volume?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "price_history_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      prices: {
        Row: {
          avg_price: number | null
          buy_price: number | null
          city_id: number
          id: number
          item_id: number
          quality: number
          sell_price: number | null
          source: Database["public"]["Enums"]["price_source"]
          source_updated_at: string | null
          updated_at: string
          updated_by: string | null
          volume: number | null
        }
        ComputedFields: never
        Insert: {
          avg_price?: number | null
          buy_price?: number | null
          city_id: number
          id?: number
          item_id: number
          quality?: number
          sell_price?: number | null
          source?: Database["public"]["Enums"]["price_source"]
          source_updated_at?: string | null
          updated_at?: string
          updated_by?: string | null
          volume?: number | null
        }
        Update: {
          avg_price?: number | null
          buy_price?: number | null
          city_id?: number
          id?: number
          item_id?: number
          quality?: number
          sell_price?: number | null
          source?: Database["public"]["Enums"]["price_source"]
          source_updated_at?: string | null
          updated_at?: string
          updated_by?: string | null
          volume?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "prices_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prices_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      qualities: {
        Row: {
          id: number
          name_pt: string
        }
        ComputedFields: never
        Insert: {
          id: number
          name_pt: string
        }
        Update: {
          id?: number
          name_pt?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          api_sync_enabled: boolean
          capital_disponivel: number
          daily_focus: number
          id: number
          premium: boolean
          server: string
          tolerancia_risco: number
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          api_sync_enabled?: boolean
          capital_disponivel?: number
          daily_focus?: number
          id?: number
          premium?: boolean
          server?: string
          tolerancia_risco?: number
          updated_by?: string | null
        }
        Update: {
          api_sync_enabled?: boolean
          capital_disponivel?: number
          daily_focus?: number
          id?: number
          premium?: boolean
          server?: string
          tolerancia_risco?: number
          updated_by?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      alert_type: "buy_below" | "sell_above"
      order_status: "open" | "partial" | "filled" | "cancelled"
      order_type: "buy" | "sell"
      price_source: "manual" | "api"
      transport_risk: "baixo" | "medio" | "alto"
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
      alert_type: ["buy_below", "sell_above"],
      order_status: ["open", "partial", "filled", "cancelled"],
      order_type: ["buy", "sell"],
      price_source: ["manual", "api"],
      transport_risk: ["baixo", "medio", "alto"],
    },
  },
} as const
