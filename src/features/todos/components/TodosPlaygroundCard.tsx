import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '@/core/theme';
import { Button, Card, Text } from '@/core/ui';
import {
  clearAllTodosDev,
  seedFortyDaysHistoryDev,
  seedThreeDaysAgoTodosDev,
  seedYesterdayTodosDev,
} from '../data/todosDevSeed';

/**
 * DEV-only playground card rendered inside DevMenu to test past days and history
 * without changing the device clock. Renders null in release builds.
 */
export function TodosPlaygroundCard(): React.JSX.Element | null {
  const [statusText, setStatusText] = useState('');
  const [busy, setBusy] = useState(false);

  if (typeof __DEV__ !== 'undefined' && !__DEV__) {
    return null;
  }

  const runAction = async (label: string, fn: () => Promise<void>) => {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      await fn();
      setStatusText(label);
    } catch (err) {
      setStatusText(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.card}>
      <Text variant="title" color="text" style={styles.title}>
        Todos playground
      </Text>
      <Text variant="caption" color="textMuted" style={styles.subtitle}>
        Seed explicit past calendar days without touching system time
      </Text>

      <Button
        title="Seed yesterday"
        variant="primary"
        disabled={busy}
        onPress={() => {
          runAction('Seeded yesterday (3 top-level items)', async () => {
            await seedYesterdayTodosDev();
          }).catch(() => {});
        }}
        accessibilityLabel="Seed yesterday to-dos"
      />

      <View style={styles.spacer} />

      <Button
        title="Seed 3 days ago"
        variant="secondary"
        disabled={busy}
        onPress={() => {
          runAction('Seeded 3 days ago', async () => {
            await seedThreeDaysAgoTodosDev();
          }).catch(() => {});
        }}
        accessibilityLabel="Seed 3 days ago to-dos"
      />

      <View style={styles.spacer} />

      <Button
        title="Seed 40 days of history"
        variant="secondary"
        disabled={busy}
        onPress={() => {
          runAction('Seeded 40 days of history', async () => {
            await seedFortyDaysHistoryDev();
          }).catch(() => {});
        }}
        accessibilityLabel="Seed 40 days of to-do history"
      />

      <View style={styles.spacer} />

      <Button
        title="Clear all to-dos"
        variant="ghost"
        disabled={busy}
        onPress={() => {
          runAction('Cleared all to-dos', async () => {
            await clearAllTodosDev();
          }).catch(() => {});
        }}
        accessibilityLabel="Clear all to-dos"
      />

      {statusText ? (
        <Text variant="caption" color="textMuted" style={styles.status}>
          {statusText}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  title: {
    marginBottom: 4,
  },
  subtitle: {
    marginBottom: spacing.md,
  },
  spacer: {
    height: spacing.sm,
  },
  status: {
    marginTop: spacing.sm,
  },
});
