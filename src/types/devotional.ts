export interface Member {
  id: string;
  name: string;
  avatar_color: string;
  has_pin: boolean;
}

export interface Verse {
  verse: number;
  text: string;
}

export interface ReactionItem {
  id: string;
  emoji: string;
  member_id: string;
  member_name: string;
}

export interface CommentItem {
  id: string;
  content: string;
  created_at: string;
  member: {
    id: string;
    name: string;
    avatar_color: string;
  };
}

export interface ReflectionData {
  id: string;
  content: string;
  prayer_request: string | null;
  published_at: string;
  reactions: ReactionItem[];
  comments: CommentItem[];
}

export interface DailyAssignmentView {
  id: string;
  psalm_number: number;
  assigned_date: string;
  cycle_number: number;
  status: 'pending' | 'completed';
  member: {
    id: string;
    name: string;
    avatar_color: string;
  };
  reflection: ReflectionData | null;
}