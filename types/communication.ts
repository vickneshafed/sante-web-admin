import type { Business } from '@/types/business';


export interface Onboarding {
	id: string;
	business_id: string;
	business?: Business;
	title: string;
	description?: string;
	image_url?: string;
	is_active: boolean
  type?: string;
	sort_order: number;
	created_at: string;
	updated_at?: string;
}

export interface Announcement {
	id: string;
	business_id: string;
	business?: Business;
	title: string;
	description: string;
	image_url?: string;
	overlay_image_url?: string;
	is_active: boolean
  type?: string;
	sort_order: number;
	start_date?: string;
	end_date?: string;
	created_at: string;
	updated_at?: string;
	_showDropdown?: boolean;
}

export interface Delivery {
	id: string;
	business_id: string;
	business?: Business;
	image_url?: string;
	delivery_type: string;
	is_active: boolean
  type?: string;
	created_at: string;
	updated_at?: string;
	_showDropdown?: boolean;
}

export interface FeedbackQuestion {
	id: string;
	business_id: string;
	business?: Business;
	question: string;
	section: string;
	image_url?: string;
	is_active: boolean
  type?: string;
	sort_order: number;
	created_at: string;
	updated_at?: string;
}

/** How an outlet takes one way of ordering in the app: on, coming soon (shown, not orderable) or off (not shown). */
export type OrderMethodState = 'on' | 'soon' | 'off'

export interface OrderMethods {
	dine_in: OrderMethodState;
	take_away: OrderMethodState;
	drive_thru: OrderMethodState;
	delivery: OrderMethodState;
}

export interface OutletOrderMethods {
	id: string;
	name: string;
	order_methods: OrderMethods;
}
