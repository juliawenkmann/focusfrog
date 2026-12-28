// The dates of the university year (Würzburg), as the university publishes them under
// "Fristen und Termine" (read on 28 December 2026: the overview page, and the PDFs for the
// winter semester 2026/27 and the summer semester 2027, the newer one where they differ).
// Known up to the winter semester 2027/28: later ones are added here once they are out.
export interface UniversityDate {
  date: string;
  title: string;
  // Good to know, or something to be done by that day. (The fee of a re-registration has to
  // have arrived by its last day.)
  kind: 'Info' | 'Deadline';
}

const info = (date: string, title: string): UniversityDate => ({ date, title, kind: 'Info' });
const deadline = (date: string, title: string): UniversityDate => ({
  date,
  title,
  kind: 'Deadline',
});

export const UNIVERSITY_DATES: UniversityDate[] = [
  info('2026-10-01', 'Winter semester starts'),
  info('2026-10-12', 'Lectures start'),
  info('2026-11-18', 'No lectures (Buß- und Bettag)'),
  info('2026-12-24', 'Lecture break starts'),
  info('2027-01-07', 'Lectures go on'),
  info('2027-01-12', 'Re-register from today (summer 2027)'),
  deadline('2027-01-26', 'Last day to re-register (summer 2027)'),
  info('2027-02-05', 'Lectures end'),
  info('2027-03-31', 'Winter semester ends'),
  info('2027-04-01', 'Summer semester starts'),
  info('2027-04-12', 'Lectures start'),
  info('2027-05-11', 'No lectures (Stiftungsfest)'),
  info('2027-05-18', 'No lectures (Tuesday after Pfingsten)'),
  info('2027-06-15', 'Re-register from today (winter 2027/28)'),
  deadline('2027-06-29', 'Last day to re-register (winter 2027/28)'),
  info('2027-07-16', 'Lectures end'),
  info('2027-09-30', 'Summer semester ends'),
  info('2027-10-01', 'Winter semester starts'),
  info('2027-10-18', 'Lectures start'),
  info('2028-01-11', 'Re-register from today (summer 2028)'),
  deadline('2028-01-25', 'Last day to re-register (summer 2028)'),
  info('2028-02-11', 'Lectures end'),
  info('2028-03-31', 'Winter semester ends'),
];
