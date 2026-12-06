import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { getDb } from '@/core/db';
import { eventBus } from '@/core/events';
import { spacing } from '@/core/theme';
import { addDays, today } from '@/core/time';
import { Button, Card, Text } from '@/core/ui';
import {
  exportBackupToDownloadsDev,
  getDevFailMidImport,
  setDevFailMidImport,
} from '@/features/backup';
import { useCardsStore } from '@/features/cards';
import { useSessionsStore } from '@/features/sessions';
import { subjectColors, useSubjectsStore } from '@/features/subjects';

/**
 * DEV-only card providing backup round-trip, mid-import failure injection,
 * and large-dataset (2000 cards + 500 sessions) seeding tools.
 */
export function BackupDevCard(): React.JSX.Element {
  const [failMidImport, setFailMidImport] = useState(() =>
    getDevFailMidImport(),
  );
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const handleExportToDownload = async () => {
    setBusy(true);
    try {
      const path = await exportBackupToDownloadsDev();
      setStatusMessage(`Exported to ${path}`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleFailMidImport = () => {
    const next = !failMidImport;
    setDevFailMidImport(next);
    setFailMidImport(next);
    setStatusMessage(
      next
        ? 'Mid-import failure injection ENABLED'
        : 'Mid-import failure injection DISABLED',
    );
  };

  const handleSeedLargeBackupData = async () => {
    if (typeof __DEV__ === 'undefined' || !__DEV__) {
      return;
    }
    setBusy(true);
    const startedAt = Date.now();
    try {
      const subjectsStore = useSubjectsStore.getState();
      if (subjectsStore.status === 'idle') {
        await subjectsStore.load();
      }
      let subjects = [...useSubjectsStore.getState().subjects];
      if (subjects.length === 0) {
        const res = await subjectsStore.add({
          name: 'Load Test',
          color: subjectColors[0]!.color,
        });
        if (res.ok) {
          subjects = [res.value];
        }
      }
      const subjectId = subjects[0]!.id;
      const now = Date.now();
      const todayStr = today(now);
      const db = getDb();

      await db.transaction(async tx => {
        for (let i = 0; i < 2000; i += 1) {
          await tx.exec(
            `INSERT INTO cards (
              id, subject_id, front, back, ease, interval_days, reps, lapses, due_at, introduced_at, last_reviewed_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 2.5, ?, ?, 0, ?, ?, ?, ?, ?);`,
            [
              `dev_big_c_${i}`,
              subjectId,
              `Big Front ${i}`,
              `Big Back ${i}`,
              i % 30,
              i % 5,
              now + (i % 14) * 86_400_000,
              i % 2 === 0 ? now : null,
              i % 2 === 0 ? now : null,
              now,
              now,
            ],
          );
        }

        for (let i = 0; i < 500; i += 1) {
          const day = addDays(todayStr, -(i % 30));
          await tx.exec(
            `INSERT INTO sessions (
              id, subject_id, mode, planned_secs, focused_secs, started_at, ended_at, day, finished
            ) VALUES (?, ?, 'countdown', 1500, 1500, ?, ?, ?, 1);`,
            [`dev_big_s_${i}`, subjectId, now - 1500_000, now, day],
          );
        }
      });

      await Promise.all([
        useCardsStore.getState().refresh(),
        useSessionsStore.getState().refresh(),
      ]);
      eventBus.emit('cards/changed', { subjectId });

      setStatusMessage(
        `Seeded 2000 cards + 500 sessions in ${Date.now() - startedAt}ms`,
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.card}>
      <Text variant="heading" color="text" style={styles.title}>
        Backup Dev Tools
      </Text>
      <Text variant="caption" color="textMuted" style={styles.subtitle}>
        Round-trip export, mid-import fault injection & large seed
      </Text>

      <Button
        title="Export to /sdcard/Download"
        variant="primary"
        disabled={busy}
        onPress={handleExportToDownload}
        accessibilityLabel="Export backup to Download folder"
      />

      <View style={styles.spacer} />

      <Button
        title={
          failMidImport
            ? 'Fail mid-import: ON (tap to disable)'
            : 'Fail mid-import: OFF (tap to enable)'
        }
        variant="secondary"
        disabled={busy}
        onPress={handleToggleFailMidImport}
        accessibilityLabel="Toggle mid-import failure injection"
      />

      <View style={styles.spacer} />

      <Button
        title="Seed 2000 cards + 500 sessions"
        variant="ghost"
        disabled={busy}
        onPress={handleSeedLargeBackupData}
        accessibilityLabel="Seed 2000 cards and 500 sessions"
      />

      {statusMessage ? (
        <Text variant="caption" color="primary" style={styles.status}>
          {statusMessage}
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
    marginBottom: spacing.xs,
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
