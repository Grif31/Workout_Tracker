import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator,
} from 'react-native';
import Reanimated from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import FieldError from '../../components/FieldError';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { TrainingStackParamsList } from '../../navigation/types';
import ExerciseListModal from '../../components/ExerciseList';
import ExerciseEditRow, { EXERCISE_ROW_HEIGHT, exerciseEditRowLabel } from '../../components/ExerciseEditRow';
import DraggableList, { useDragScroll } from '../../components/DraggableList';
import ExerciseProgrammingModal, { ProgrammingValue } from '../../components/ExerciseProgrammingModal';
import UndoBar from '../../components/UndoBar';
import { useTheme, type Colors } from '../../context/ThemeContext';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { muscleGroups } from '../../constants/muscleGroups';
import { apiFetch, isNetworkError } from '../../utils/api';
import { toBackendExerciseType } from '../../components/NewExerciseForm';
import { showToast } from '../../utils/toast';
import { loadExerciseList } from '../../utils/exerciseCache';
import { useAuth } from '../../context/AuthContext';
import { buildTemplatePrefill, parseProgramming, type ProgrammingEntry, type TemplateExercise } from '../../utils/templatePrefill';
import { useDiscardGuard } from '../../utils/useDiscardGuard';
import { captureAndShare } from '../../utils/shareCapture';
import TemplateShareCard from '../../components/share/TemplateShareCard';
import SupersetPickerModal from '../../components/workout/SupersetPickerModal';
import { normalizeSupersets, restoreExercise, pairExercises, removeFromSuperset, supersetPositions, canJoinSuperset, reorderExercises, supersetBreakMessage } from '../../utils/supersets';

type Props = NativeStackScreenProps<TrainingStackParamsList, 'TemplateDetail'>;
type Exercise = TemplateExercise;
type Template = { id: number; name: string; exercises: Exercise[]; programming_json?: string | null };
type RemovedState = { index: number; exercise: Exercise; mates: number[] } | null;

// What the user can change, for spotting unsaved edits
const snapshot = (name: string, exercises: Exercise[], prog: Record<number, ProgrammingEntry>) =>
  JSON.stringify({
    name: name.trim(),
    ids: exercises.map(e => e.id),
    groups: exercises.map(e => e.superset_group ?? null),
    prog: exercises.map(e => prog[e.id] ?? null),
  });

export default function TemplateDetailScreen({ route, navigation }: Props) {
  const { templateId, muscleGroups: targetMuscles } = route.params;
  // No id means a template being created. Nothing exists on the server until
  // the first save, so backing out never leaves an empty template behind.
  const isNew = templateId == null;
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user } = useAuth();

  const [name, setName] = useState(isNew ? 'New Template' : '');
  const [nameError, setNameError] = useState('');
  const scroll = useDragScroll();
  const scrollRef = scroll.ref;
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [progMap, setProgMap] = useState<Record<number, ProgrammingEntry>>({});
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [switchExId, setSwitchExId] = useState<number | null>(null);
  const [editExId, setEditExId] = useState<number | null>(null);
  const [removed, setRemoved] = useState<RemovedState>(null);
  const [supersetAnchorIdx, setSupersetAnchorIdx] = useState<number | null>(null);
  const [listDragging, setListDragging] = useState(false);
  // Shows the "log it now?" bar right after a new template's first save
  const [justCreated, setJustCreated] = useState(false);
  const [sharing, setSharing] = useState(false);
  const shareCardRef = useRef<View>(null);
  // The template as loaded or last saved; null until it has loaded
  const [initial, setInitial] = useState<string | null>(() => (isNew ? snapshot('New Template', [], {}) : null));
  const dirty = initial != null && snapshot(name, exercises, progMap) !== initial;
  const leave = useDiscardGuard(navigation, dirty, "Your template changes haven't been saved.");

  const fetchTemplate = async () => {
    try {
      const [tmplRes] = await Promise.all([
        isNew ? null : apiFetch(`/api/workout-templates/${templateId}`),
        loadExerciseList(user?.id, data => setAllExercises(data as Exercise[])),
      ]);
      if (tmplRes?.ok) {
        const data: Template = await tmplRes.json();
        const prog = parseProgramming(data.programming_json);
        setName(data.name);
        setExercises(data.exercises);
        setProgMap(prog);
        setInitial(snapshot(data.name, data.exercises, prog));
      }
    } catch (err) {
      if (!isNetworkError(err)) Alert.alert("Couldn't Load Template", 'Try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchTemplate(); }, [templateId]));

  const handlePickExercise = (ex: { id: number; name: string }) => {
    const full = allExercises.find(e => e.id === ex.id);
    if (!full) return;

    if (switchExId != null) {
      if (exercises.some(e => e.id === full.id && e.id !== switchExId)) {
        Alert.alert('Already added', `${full.name} is already in this template`);
        return;
      }
      // Replace in place, keeping the superset (unless the new one is cardio);
      // carry programming over to the new exercise
      setExercises(prev => normalizeSupersets(prev.map(e =>
        e.id === switchExId ? { ...full, superset_group: e.superset_group ?? null } : e)));
      setProgMap(prev => {
        const old = prev[switchExId];
        if (!old) return prev;
        const next = { ...prev };
        delete next[switchExId];
        next[full.id] = { ...old, exercise_template_id: full.id };
        return next;
      });
      setSwitchExId(null);
    } else {
      // Adding is multi-select, which calls this once per picked exercise. One
      // already in the template is skipped silently: an Alert per duplicate
      // would stack when several are picked at once.
      if (!exercises.some(e => e.id === full.id)) setExercises(prev => [...prev, full]);
    }
    setPickerVisible(false);
  };

  const removeExercise = (id: number) => {
    const index = exercises.findIndex(e => e.id === id);
    if (index < 0) return;
    const exercise = exercises[index];
    const mates = exercise.superset_group == null ? [] : exercises
      .filter(e => e.id !== id && e.superset_group === exercise.superset_group)
      .map(e => e.id);
    setExercises(prev => normalizeSupersets(prev.filter(e => e.id !== id)));
    setRemoved({ index, exercise, mates });
  };

  const undoRemove = () => {
    if (!removed) return;
    const { index, exercise, mates } = removed;
    setExercises(prev => {
      if (prev.some(e => e.id === exercise.id)) return prev;
      return restoreExercise(prev, exercise, index, e => mates.includes(e.id), mates.length);
    });
    setRemoved(null);
  };

  const handleProgrammingSave = (value: ProgrammingValue | null) => {
    if (editExId == null) return;
    setProgMap(prev => {
      const next = { ...prev };
      if (value) {
        next[editExId] = { exercise_template_id: editExId, sets: value.sets, reps: value.reps, rpe: value.rpe };
      } else {
        delete next[editExId];
      }
      return next;
    });
    setEditExId(null);
  };

  // A missing or taken name is shown under the name field, scrolled into view
  const showNameError = (message: string) => {
    setNameError(message);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const handleSave = async () => {
    if (!name.trim()) { showNameError('Name this template to save it.'); return; }
    setSaving(true);
    try {
      const res = await apiFetch(isNew ? '/api/workout-templates' : `/api/workout-templates/${templateId}`, {
        method: isNew ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          exercise_template_ids: exercises.map(e => e.id),
          superset_groups: normalizeSupersets(exercises).map(e => e.superset_group ?? null),
          programming: exercises.filter(e => progMap[e.id]).map(e => progMap[e.id]),
        }),
      });
      if (res.status === 409) {
        const data = await res.json();
        showNameError(data.message || 'You already have a template with this name.');
      } else if (!res.ok) {
        Alert.alert(isNew ? "Couldn't Create Template" : "Couldn't Save Template", 'Try again in a moment.');
      } else if (isNew) {
        const data = await res.json();
        // Stay here as the saved template: the new id brings back Log Workout
        // and Delete. A pending exercise-removal undo is dropped, since the save
        // already committed the removal and both bars sit in the same spot.
        navigation.setParams({ templateId: data.id });
        setRemoved(null);
        setJustCreated(true);
        setInitial(snapshot(name, exercises, progMap));
      } else {
        // Toast, not an Alert: ToastBanner lives at the app root, so it stays up
        // through goBack instead of making the user tap OK before leaving.
        showToast('Template saved');
        leave(() => navigation.goBack());
      }
    } catch (err) {
      if (!isNetworkError(err)) Alert.alert("Couldn't Save Template", 'Try again in a moment.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert('Delete Template', `Delete "${name}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            const res = await apiFetch(`/api/workout-templates/${templateId}`, { method: 'DELETE' });
            if (res.ok) {
              leave(() => navigation.goBack());
            } else if (res.status === 409) {
              const data = await res.json();
              Alert.alert(
                'Cannot Delete Template',
                data.message ?? 'This template is used in a routine. Remove it from the routine or delete the routine first.',
              );
            } else {
              Alert.alert("Couldn't Delete Template", 'Try again in a moment.');
            }
          } catch (err) {
            if (!isNetworkError(err)) Alert.alert("Couldn't Delete Template", 'Try again in a moment.');
          }
        },
      },
    ]);
  };

  const handleLog = () => {
    (navigation as any).navigate('DashboardTab', {
      screen: 'WorkoutLog',
      initial: false,
      // progMap, not the saved programming_json: unsaved programming edits made
      // on this screen should carry into the workout being logged.
      params: { prefill: buildTemplatePrefill(name, exercises, progMap) },
    });
  };

  const handleShare = async () => {
    setSharing(true);
    try {
      await captureAndShare(shareCardRef, 'Share your template');
    } finally {
      setSharing(false);
    }
  };

  const editExercise = editExId != null ? exercises.find(e => e.id === editExId) : null;
  const supersetPos = supersetPositions(exercises);
  const pairable = exercises.filter(canJoinSuperset).length >= 2;

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.save} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Off-screen card for screenshot capture. Built from what's on screen,
          unsaved edits included, the same way Log Workout is. */}
      {!isNew && exercises.length > 0 && (
        <View ref={shareCardRef} style={styles.offscreen} collapsable={false}>
          <TemplateShareCard
            templateName={name.trim() || 'Workout Template'}
            exercises={exercises.map(e => ({
              name: e.name,
              muscleGroup: e.muscle_group,
              equipment: e.equipment,
              sets: progMap[e.id]?.sets,
              reps: progMap[e.id]?.reps,
              rpe: progMap[e.id]?.rpe,
            }))}
            accentColor={colors.accentDark}
          />
        </View>
      )}

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Template</Text>
        {isNew ? (
          // Nothing to delete before the first save. The spacer stands in for
          // the button so space-between doesn't push the title to the right.
          <View style={styles.headerSpacer} />
        ) : (
          <View style={styles.headerActions}>
            {exercises.length > 0 && (
              <TouchableOpacity onPress={handleShare} disabled={sharing} hitSlop={8} accessibilityRole="button" accessibilityLabel="Share template">
                {sharing ? (
                  <ActivityIndicator color={colors.textPrimary} size="small" />
                ) : (
                  <Ionicons name="share-outline" size={22} color={colors.textPrimary} />
                )}
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={handleDelete}>
              <Text style={styles.deleteText}>Delete</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <Reanimated.ScrollView ref={scrollRef} contentContainerStyle={styles.content} scrollEnabled={!listDragging}>
        <TextInput
          style={[styles.nameInput, !!nameError && styles.nameInputError]}
          value={name}
          onChangeText={v => { setName(v); if (nameError) setNameError(''); }}
          placeholder="Template name"
          placeholderTextColor={colors.placeholder}
          accessibilityLabel="Template name"
        />
        <FieldError message={nameError} style={styles.nameErrorText} />
        {!isNew && (
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.logBtn} onPress={handleLog}>
              <Ionicons name="play" size={14} color={colors.accentText} />
              <Text style={styles.logBtnText}>Log Workout</Text>
            </TouchableOpacity>
          </View>
        )}
        <Text style={styles.sectionLabel}>Exercises ({exercises.length})</Text>

        {exercises.length === 0 ? (
          <Text style={styles.emptyText}>No exercises yet. Tap Add to get started</Text>
        ) : (
          <DraggableList
            data={exercises}
            keyExtractor={item => item.id.toString()}
            rowHeight={EXERCISE_ROW_HEIGHT}
            gap={spacing.sm}
            onDragActiveChange={setListDragging}
            scroll={scroll}
            onReorder={(from, to) => {
              const message = supersetBreakMessage(exercises, reorderExercises(exercises, from, to), e => e.id);
              if (message) showToast(message);
              setExercises(prev => reorderExercises(prev, from, to));
            }}
            rowAccessibilityLabel={(item, index) => exerciseEditRowLabel({
              name: item.name, programming: progMap[item.id], supersetLabel: supersetPos[index]?.label,
            })}
            renderItem={(item, index) => (
              <ExerciseEditRow
                name={item.name}
                muscleGroup={item.muscle_group}
                equipment={item.equipment}
                programming={progMap[item.id] ?? null}
                swipeEnabled={!listDragging}
                onDelete={() => removeExercise(item.id)}
                onSwitch={() => { setSwitchExId(item.id); setPickerVisible(true); }}
                onEdit={() => setEditExId(item.id)}
                onSuperset={pairable && canJoinSuperset(item) ? () => setSupersetAnchorIdx(index) : undefined}
                supersetLabel={supersetPos[index]?.label}
              />
            )}
          />
        )}

        <TouchableOpacity style={styles.addBtn} onPress={() => { setSwitchExId(null); setPickerVisible(true); }}>
          <Ionicons name="add" size={18} color={colors.save} />
          <Text style={styles.addBtnText}>Add Exercise</Text>
        </TouchableOpacity>
        {exercises.length > 0 && (
          <Text style={styles.editHint}>
            Swipe left for actions · hold to reorder
          </Text>
        )}

        <TouchableOpacity
          style={[styles.saveBtn, saving && { opacity: 0.6 }]}
          onPress={handleSave}
          disabled={saving}
        >
          <Text style={styles.saveBtnText}>
            {saving ? 'Saving…' : isNew ? 'Save Template' : 'Save Changes'}
          </Text>
        </TouchableOpacity>
      </Reanimated.ScrollView>

      <UndoBar
        visible={removed !== null}
        undoKey={removed}
        message={removed ? `Removed ${removed.exercise.name}` : ''}
        onUndo={undoRemove}
        onDismiss={() => setRemoved(null)}
      />

      <UndoBar
        visible={justCreated}
        message="Template saved. Log it now?"
        actionLabel="Log Now"
        prominent
        bottomOffset={spacing.xl}
        onUndo={() => { setJustCreated(false); handleLog(); }}
        onDismiss={() => setJustCreated(false)}
      />

      <ExerciseListModal
        visible={pickerVisible}
        onClose={() => { setPickerVisible(false); setSwitchExId(null); }}
        exercises={allExercises}
        onSelect={handlePickExercise}
        // Single-select when swapping an exercise; multi-select when adding.
        multiSelect={switchExId == null}
        initialMuscle={targetMuscles?.[0]}
        onAddExercise={async (name, muscle, equipment, exerciseType) => {
          const res = await apiFetch('/api/exercises', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, muscle_group: muscle, equipment, exercise_type: toBackendExerciseType(exerciseType) }),
          });
          if (res.ok) await loadExerciseList(user?.id, data => setAllExercises(data as Exercise[]));
        }}
        muscleGroups={muscleGroups}
      />

      <SupersetPickerModal
        anchorIdx={supersetAnchorIdx}
        exercises={exercises}
        onPick={partnerIdx => {
          if (supersetAnchorIdx != null) setExercises(prev => pairExercises(prev, supersetAnchorIdx, partnerIdx));
          setSupersetAnchorIdx(null);
        }}
        onRemove={() => {
          if (supersetAnchorIdx != null) setExercises(prev => removeFromSuperset(prev, supersetAnchorIdx));
          setSupersetAnchorIdx(null);
        }}
        onClose={() => setSupersetAnchorIdx(null)}
      />

      <ExerciseProgrammingModal
        visible={editExId !== null}
        exerciseName={editExercise?.name ?? ''}
        isHold={editExercise?.exercise_type === 'duration'}
        initial={editExId != null ? progMap[editExId] ?? null : null}
        onClose={() => setEditExId(null)}
        onSave={handleProgrammingSave}
      />
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: { padding: 2 },
  headerTitle: { fontSize: typography.fontSize.lg, fontWeight: '700', color: colors.textPrimary },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  offscreen: { position: 'absolute', left: -9999, top: -9999 },
  deleteText: { color: colors.danger, fontWeight: '600', fontSize: typography.fontSize.sm },
  // backBtn's 24px icon plus its 2px padding on each side
  headerSpacer: { width: 28 },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  nameInput: {
    fontSize: typography.fontSize.xl,
    fontWeight: '700',
    color: colors.textPrimary,
    borderBottomWidth: 2,
    borderBottomColor: colors.inputBorder,
    paddingBottom: spacing.xs,
    marginBottom: spacing.md,
  },
  // The error sits between the field and what follows, so the field gives up its gap to it
  nameInputError: { borderBottomColor: colors.danger, marginBottom: 0 },
  nameErrorText: { marginBottom: spacing.md },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  logBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.accent,
    borderRadius: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  logBtnText: { color: colors.accentText, fontWeight: '600', fontSize: typography.fontSize.sm },
  saveBtn: {
    backgroundColor: colors.save,
    borderRadius: spacing.sm,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  saveBtnText: { color: colors.accentText, fontWeight: '600', fontSize: typography.fontSize.sm },
  sectionLabel: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.sm,
  },
  emptyText: { textAlign: 'center', color: colors.textSecondary, marginVertical: spacing.lg },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.save,
    borderRadius: spacing.sm,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
  },
  addBtnText: { color: colors.save, fontWeight: '600', fontSize: typography.fontSize.sm },
  editHint: {
    fontSize: typography.fontSize.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.md,
  },
});
