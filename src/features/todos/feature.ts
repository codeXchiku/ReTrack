import type { FeatureManifest } from '@/core/registry/types';
import { EarlierTodosSection } from './components/EarlierTodosSection';
import { TodayTodoCard } from './components/TodayTodoCard';
import { todosBackupProvider } from './data/backupProvider';
import { TodoDayScreen } from './screens/TodoDayScreen';
import { TodoEditorScreen } from './screens/TodoEditorScreen';
import { TodoHistoryScreen } from './screens/TodoHistoryScreen';

export const manifest: FeatureManifest = {
  id: 'todos',
  screens: [
    {
      name: 'TodoDay',
      component: TodoDayScreen,
      options: { headerShown: false },
    },
    {
      name: 'TodoHistory',
      component: TodoHistoryScreen,
      options: { headerShown: false },
    },
    {
      name: 'TodoEditor',
      component: TodoEditorScreen,
      options: {
        presentation: 'transparentModal',
        animation: 'fade',
        headerShown: false,
        gestureEnabled: false,
      },
    },
  ],
  slots: {
    'home.dashboard': [
      {
        id: 'todos.today',
        order: 10,
        component: TodayTodoCard,
      },
      {
        id: 'todos.earlier',
        order: 11,
        component: EarlierTodosSection,
      },
    ],
  },
  backup: todosBackupProvider,
};
