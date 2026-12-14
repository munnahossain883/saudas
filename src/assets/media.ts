import heroHumanitarianImg from './images/hero_humanitarian_aid.webp';
import activityBloodCampImg from './images/activity_blood_camp.webp';
import activityEducationAidImg from './images/activity_education_aid.webp';
import activityWinterReliefImg from './images/activity_winter_relief.webp';

export const SAUDAS_MEDIA = {
  heroHumanitarian: heroHumanitarianImg,
  bloodCamp: activityBloodCampImg,
  educationAid: activityEducationAidImg,
  winterRelief: activityWinterReliefImg,
};

export const SAUDAS_MEDIA_DIMENSIONS = {
  hero: { width: 1024, height: 572 },
  card: { width: 760, height: 567 },
} as const;

export function resolveMediaUrl(url?: string, category?: string): string {
  const clean = (url || '').trim();
  const pickByCategory = () => {
    if (category === 'blood_camp') return SAUDAS_MEDIA.bloodCamp;
    if (category === 'education') return SAUDAS_MEDIA.educationAid;
    if (category === 'food_distribution') return SAUDAS_MEDIA.winterRelief;
    return SAUDAS_MEDIA.heroHumanitarian;
  };

  if (!clean) return pickByCategory();

  if (clean.startsWith('/assets/')) {
    if (clean.includes('activity_blood_camp')) return SAUDAS_MEDIA.bloodCamp;
    if (clean.includes('activity_education_aid')) return SAUDAS_MEDIA.educationAid;
    if (clean.includes('activity_winter_relief')) return SAUDAS_MEDIA.winterRelief;
    if (clean.includes('hero_humanitarian_aid')) return SAUDAS_MEDIA.heroHumanitarian;
    return pickByCategory();
  }

  return clean;
}
