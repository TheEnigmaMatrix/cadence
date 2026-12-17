import { DayTemplate } from '../types';

export const DAY_TEMPLATES: DayTemplate[] = [
  {
    id: 'college-work',
    name: 'Focused Work / College Day',
    description: 'Deep morning block, core day work, and evening workout.',
    items: [
      { title: 'Morning Deep Focus', startHour: 9, startMinute: 0, durationMinutes: 90, category: 'focus' },
      { title: 'Core Classes / Work', startHour: 11, startMinute: 0, durationMinutes: 300, category: 'personal', isFixed: true },
      { title: 'Gym / Evening Workout', startHour: 18, startMinute: 0, durationMinutes: 60, category: 'routine' },
    ],
  },
  {
    id: 'exam-sprint',
    name: 'Exam / Study Sprint',
    description: 'Three high-retention study blocks with healthy breaks.',
    items: [
      { title: 'Concept Study Block 1', startHour: 9, startMinute: 0, durationMinutes: 120, category: 'focus' },
      { title: 'Practice Problems / Mock', startHour: 14, startMinute: 0, durationMinutes: 120, category: 'focus' },
      { title: 'Flashcards & Revision', startHour: 19, startMinute: 0, durationMinutes: 90, category: 'focus' },
    ],
  },
  {
    id: 'sunday-reset',
    name: 'Sunday Reset',
    description: 'Plan the week, clear errands, and prep for Monday.',
    items: [
      { title: 'Weekly Review & Goal Plan', startHour: 10, startMinute: 0, durationMinutes: 60, category: 'focus' },
      { title: 'Room Tidy & Laundry', startHour: 16, startMinute: 0, durationMinutes: 60, category: 'personal' },
      { title: 'Prep Bag & Outfit for Monday', startHour: 20, startMinute: 0, durationMinutes: 30, category: 'routine' },
    ],
  },
];
