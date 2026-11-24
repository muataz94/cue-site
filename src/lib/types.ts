export type Category = 'ugc' | 'product' | 'portrait' | 'asmr' | 'wildlife' | 'other';

export type Item = {
  id: string;
  title: string;
  prompt: string;
  model: string | null;
  category: Category;
  views: number;
  publishedAt: string;
  url: string;
  thumb: string;
  hidden: boolean;
};
