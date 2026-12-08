export type Course = {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  objective: string;
  contents: string[];
  audience: string;
  modality: string;
  priceClp: number;
  durationHours: number;
  deliveryMode?: "synchronous" | "asynchronous" | "mixed";
  moodleCourseUrl?: string;
};

export type Testimonial = {
  id: string;
  quote: string;
  name: string;
  role: string;
  photoUrl: string;
};

export type CourseSchedule = {
  id: string;
  courseTitle: string;
  courseId?: string | null;
  capacity?: number | null;
  availableSeats?: number | null;
  enrollmentOpen?: boolean;
  startDate: string;
  endDate?: string;
  timeLabel?: string;
  modality: string;
  note?: string;
};

export type SiteContent = {
  brandName: string;
  logoText: string;
  eyebrow: string;
  heroTitle: string;
  heroBody: string;
  primaryCta: string;
  secondaryCta: string;
  aboutTitle: string;
  aboutBody: string;
  aboutHighlightTitle: string;
  aboutHighlightBody: string;
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
  moodleUrl: string;
};



export type HomepageData = {
  content: SiteContent;
  courses: Course[];
  testimonials: Testimonial[];
  schedules: CourseSchedule[];
  demo: boolean;
  embedMoodle: boolean;
  classroom: { eyebrow:string; title:string; body:string };
};


