import type { FeatureManifest } from '@/core/registry/types';
import { CardsIcon } from '@/core/ui';
import { CardEditorScreen } from './screens/CardEditorScreen';
import { LibraryScreen } from './screens/LibraryScreen';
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
