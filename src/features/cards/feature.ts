import type { FeatureManifest } from '@/core/registry/types';
import { CardsIcon } from '@/core/ui';
import { BreakReviewCard } from './components/BreakReviewCard';
import { cardsBackupProvider } from './data/backupProvider';
import { CardEditorScreen } from './screens/CardEditorScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { QuickReviewScreen } from './screens/QuickReviewScreen';
import { ReviewScreen } from './screens/ReviewScreen';
import { SubjectCardsScreen } from './screens/SubjectCardsScreen';
import { setupCardsListeners, useCardsStore } from './store/cardsStore';

export const manifest: FeatureManifest = {
  id: 'cards',
  screens: [
    {
      name: 'SubjectCards',
      component: SubjectCardsScreen,
      options: { title: 'Cards' },
    },
    {
      name: 'QuickReview',
      component: QuickReviewScreen,
      options: {
        presentation: 'card',
        headerShown: false,
      },
    },
    {
      name: 'CardEditor',
      component: CardEditorScreen,
      options: {
        presentation: 'transparentModal',
        animation: 'fade',
        headerShown: false,
        gestureEnabled: false,
      },
    },
  ],
  slots: {
    'focus.breakPanel': [
      {
        id: 'cards.breakReview',
        order: 10,
        component: BreakReviewCard,
      },
    ],
  },
  backup: cardsBackupProvider,
  init: async () => {
    setupCardsListeners();
    await useCardsStore.getState().refresh();
  },
  tabs: [
    {
      id: 'cards',
      title: 'Cards',
      order: 30,
      icon: CardsIcon,
    },
  ],
  subTabs: [
    {
      tabId: 'cards',
      id: 'review',
      title: 'Review',
      order: 10,
      component: ReviewScreen,
    },
    {
      tabId: 'cards',
      id: 'library',
      title: 'Library',
      order: 20,
      component: LibraryScreen,
    },
  ],
};
