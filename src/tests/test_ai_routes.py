"""
Tests for AI generation routes:
  POST /api/ai/generate  — returns a 200 preview, persists nothing
  POST /api/ai/save      — persists a previewed routine/template, returns 201
  POST /api/ai/insights  — returns AI coaching insights, persists nothing
  POST /api/ai/weekly-review — returns the three-part weekly review, persists nothing
"""
import sys
import json
import os
import pytest
from unittest.mock import MagicMock, patch


# ---------------------------------------------------------------------------
# Mock helpers
# ---------------------------------------------------------------------------

def _make_anthropic_mock(response_json: dict) -> MagicMock:
    """Build a fake `anthropic` module whose Anthropic client returns a fixed JSON string."""
    mock_content = MagicMock(type="text")
    mock_content.text = json.dumps(response_json)

    mock_message = MagicMock()
    mock_message.content = [mock_content]

    mock_client = MagicMock()
    mock_client.messages.create.return_value = mock_message

    mock_anthropic = MagicMock()
    mock_anthropic.Anthropic.return_value = mock_client
    return mock_anthropic


ROUTINE_JSON = {
    'name': 'AI Push Pull Legs',
    'description': 'A classic 3-day split.',
    'days': [
        {'label': 'Push', 'exercises': ['Bench Press', 'Overhead Press', 'Tricep Dips']},
        {'label': 'Pull', 'exercises': ['Pull-Up', 'Barbell Row', 'Bicep Curl']},
        {'label': 'Legs', 'exercises': ['Squat', 'Leg Press', 'Calf Raise']},
    ],
}

TEMPLATE_JSON = {
    'name': 'AI Upper Body',
    'exercises': ['Bench Press', 'Overhead Press', 'Pull-Up', 'Barbell Row', 'Bicep Curl'],
}

INSIGHTS_JSON = {
    'insights': [
        {'title': 'Add pulling volume', 'body': 'Your back sets are below MEV this week.'},
        {'title': 'Deload soon', 'body': 'Average RPE has been 9+ for two weeks.'},
    ],
}


def _texts(insights):
    """Insights as the model wrote them: the route adds an id and the stored fields."""
    return [{'title': i['title'], 'body': i['body']} for i in insights]


def auth_headers(token):
    return {'Authorization': f'Bearer {token}'}


def seed_exercise_template(name='Bench Press'):
    """Insert a global library exercise so _match_exercises has something to hit."""
    from models import db, ExerciseTemplate
    tmpl = ExerciseTemplate(name=name, equipment='Barbell')
    db.session.add(tmpl)
    db.session.commit()
    return tmpl.id


# ---------------------------------------------------------------------------
# Authentication guard
# ---------------------------------------------------------------------------

class TestGenerateAuth:

    def test_generate_requires_auth(self, client):
        res = client.post('/api/ai/generate', json={
            'days_per_week': 3, 'goal': 'general', 'experience': 'beginner',
            'generate_type': 'routine',
        })
        assert res.status_code == 401

    def test_save_requires_auth(self, client):
        res = client.post('/api/ai/save', json={'type': 'template', 'name': 'X'})
        assert res.status_code == 401


# ---------------------------------------------------------------------------
# Missing API key
# ---------------------------------------------------------------------------

class TestGenerateMissingApiKey:

    def test_returns_503_when_no_api_key(self, client, auth_token):
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop('ANTHROPIC_API_KEY', None)
            res = client.post(
                '/api/ai/generate',
                json={'days_per_week': 3, 'goal': 'general', 'experience': 'beginner', 'generate_type': 'routine'},
                headers=auth_headers(auth_token),
            )
        assert res.status_code == 503
        assert 'not configured' in res.get_json()['message'].lower()


# ---------------------------------------------------------------------------
# Private custom exercises must not reach another user's preview
# ---------------------------------------------------------------------------

class TestGeneratePrivateExercises:
    """_match_exercises used to scan every user's templates, so a custom
    exercise could shadow a library one in someone else's generated preview."""

    SECRET = 'Alice Rehab Press'

    def _generate(self, client, token, response_json):
        mock_ant = _make_anthropic_mock(response_json)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                return client.post('/api/ai/generate', json={
                    'days_per_week': 3, 'goal': 'general',
                    'experience': 'beginner', 'generate_type': 'template',
                }, headers=auth_headers(token))

    def test_name_collision_resolves_to_the_library_row(self, client, auth_token, auth_token2):
        global_id = seed_exercise_template('Bench Press')
        mine = client.post('/api/exercises', json={'name': 'Bench Press', 'muscle_group': 'Chest'},
                           headers=auth_headers(auth_token))
        assert mine.status_code == 201

        res = self._generate(client, auth_token2, {'name': 'Probe', 'exercises': ['Bench Press']})
        assert res.status_code == 200
        matched = res.get_json()['exercises']
        assert [e['id'] for e in matched] == [global_id]

    def test_another_users_private_exercise_never_matches(self, client, auth_token, auth_token2):
        seed_exercise_template('Bench Press')
        secret = client.post('/api/exercises', json={'name': self.SECRET, 'muscle_group': 'Chest'},
                             headers=auth_headers(auth_token))
        assert secret.status_code == 201

        for probe in (self.SECRET, 'rehab'):
            res = self._generate(client, auth_token2, {'name': 'Probe', 'exercises': [probe]})
            assert res.status_code == 200
            assert self.SECRET not in res.get_data(as_text=True), probe

    def test_owner_still_matches_their_own_custom_exercise(self, client, auth_token):
        secret = client.post('/api/exercises', json={'name': self.SECRET, 'muscle_group': 'Chest'},
                             headers=auth_headers(auth_token))
        assert secret.status_code == 201

        res = self._generate(client, auth_token, {'name': 'Probe', 'exercises': [self.SECRET]})
        assert res.status_code == 200
        assert [e['id'] for e in res.get_json()['exercises']] == [secret.get_json()['id']]


# ---------------------------------------------------------------------------
# Routine generation — 200 preview, nothing persisted
# ---------------------------------------------------------------------------

class TestGenerateRoutine:

    def _post(self, client, token, **kwargs):
        payload = {
            'days_per_week': 3, 'goal': 'general',
            'experience': 'beginner', 'generate_type': 'routine',
            **kwargs,
        }
        mock_ant = _make_anthropic_mock(ROUTINE_JSON)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                return client.post('/api/ai/generate', json=payload, headers=auth_headers(token))

    def test_returns_200_preview(self, client, auth_token):
        res = self._post(client, auth_token)
        assert res.status_code == 200

    def test_response_type_is_routine(self, client, auth_token):
        data = self._post(client, auth_token).get_json()
        assert data['type'] == 'routine'

    def test_preview_has_name_and_day_labels(self, client, auth_token):
        data = self._post(client, auth_token).get_json()
        assert data['name'] == ROUTINE_JSON['name']
        assert [d['label'] for d in data['days']] == ['Push', 'Pull', 'Legs']

    def test_preview_matches_known_exercises(self, client, auth_token):
        tmpl_id = seed_exercise_template('Bench Press')
        data = self._post(client, auth_token).get_json()
        push_exercises = data['days'][0]['exercises']
        matched = next(e for e in push_exercises if e['name'] == 'Bench Press')
        assert matched['id'] == tmpl_id
        assert 'muscle_group' in matched

    def test_generate_persists_nothing(self, client, auth_token):
        self._post(client, auth_token)
        routines = client.get('/api/routines', headers=auth_headers(auth_token)).get_json()
        assert routines == []

    def test_anthropic_called_with_correct_model(self, client, auth_token):
        mock_ant = _make_anthropic_mock(ROUTINE_JSON)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                client.post(
                    '/api/ai/generate',
                    json={'days_per_week': 3, 'goal': 'strength', 'experience': 'intermediate', 'generate_type': 'routine'},
                    headers=auth_headers(auth_token),
                )
        call_kwargs = mock_ant.Anthropic.return_value.messages.create.call_args[1]
        assert 'haiku' in call_kwargs['model']


# ---------------------------------------------------------------------------
# Template generation — 200 preview, nothing persisted
# ---------------------------------------------------------------------------

class TestGenerateTemplate:

    def _post(self, client, token, **kwargs):
        payload = {
            'days_per_week': 3, 'goal': 'hypertrophy',
            'experience': 'intermediate', 'generate_type': 'template',
            **kwargs,
        }
        mock_ant = _make_anthropic_mock(TEMPLATE_JSON)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                return client.post('/api/ai/generate', json=payload, headers=auth_headers(token))

    def test_returns_200_preview(self, client, auth_token):
        res = self._post(client, auth_token)
        assert res.status_code == 200

    def test_response_type_is_template(self, client, auth_token):
        data = self._post(client, auth_token).get_json()
        assert data['type'] == 'template'

    def test_preview_has_name(self, client, auth_token):
        data = self._post(client, auth_token).get_json()
        assert data['name'] == TEMPLATE_JSON['name']

    def test_preview_matches_known_exercises(self, client, auth_token):
        tmpl_id = seed_exercise_template('Barbell Row')
        data = self._post(client, auth_token).get_json()
        matched = next(e for e in data['exercises'] if e['name'] == 'Barbell Row')
        assert matched['id'] == tmpl_id

    def test_generate_persists_nothing(self, client, auth_token):
        self._post(client, auth_token)
        templates = client.get('/api/workout-templates', headers=auth_headers(auth_token)).get_json()
        assert templates == []


class TestGenerateMuscleFocus:
    """Asked for biceps and triceps, the model returned Bench Press and wrist curls
    (2026-12-08): picked muscles must be each exercise's main target."""

    LIBRARY = [
        ('Bench Press', 'Chest, Triceps, Shoulders'),
        ('Skull Crusher', 'Triceps'),
        ('Hammer Curl', 'Biceps, Forearms'),
        ('Wrist Curl', 'Forearms'),
        ('Barbell Curl', 'Biceps'),
    ]

    def _generate(self, client, token, exercises, muscles):
        from models import db, ExerciseTemplate, ExerciseMuscleMapping
        for name, mg in self.LIBRARY:
            tmpl = ExerciseTemplate(name=name, equipment='Barbell')
            db.session.add(tmpl)
            db.session.flush()
            for j, m in enumerate(mg.split(', ')):
                db.session.add(ExerciseMuscleMapping(exercise_template_id=tmpl.id, muscle_group=m, is_primary=j == 0))
        db.session.commit()
        mock_ant = _make_anthropic_mock({'name': 'Arms', 'exercises': exercises})
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post('/api/ai/generate', json={
                    'days_per_week': 3, 'goal': 'hypertrophy', 'experience': 'intermediate',
                    'generate_type': 'template', 'muscles': muscles,
                }, headers=auth_headers(token))
        assert res.status_code == 200, res.get_json()
        prompt = mock_ant.Anthropic.return_value.messages.create.call_args.kwargs['messages'][0]['content']
        self.exercises = res.get_json()['exercises']
        return [e['name'] for e in self.exercises], prompt

    def test_drops_exercises_whose_main_muscle_was_not_picked(self, client, auth_token):
        names, prompt = self._generate(client, auth_token,
            ['Bench Press', 'Skull Crusher', 'Hammer Curl', 'Wrist Curl', 'Barbell Curl'], ['Biceps', 'Triceps'])
        assert names == ['Skull Crusher', 'Hammer Curl', 'Barbell Curl']
        assert 'main target' in prompt and 'overrides the undertrained-muscle' in prompt

    def test_keeps_the_plan_whole_rather_than_leave_one_exercise(self, client, auth_token):
        names, _ = self._generate(client, auth_token, ['Bench Press', 'Skull Crusher', 'Wrist Curl'], ['Triceps'])
        assert names == ['Bench Press', 'Skull Crusher', 'Wrist Curl']

    def test_no_muscles_picked_keeps_everything(self, client, auth_token):
        names, _ = self._generate(client, auth_token, ['Bench Press', 'Wrist Curl'], [])
        assert names == ['Bench Press', 'Wrist Curl']

    def test_a_pair_that_loses_its_partner_splits(self, client, auth_token):
        exercises = [
            {'exercise': 'Bench Press', 'superset': 'A'}, {'exercise': 'Skull Crusher', 'superset': 'A'},
            {'exercise': 'Hammer Curl', 'superset': 'B'}, {'exercise': 'Barbell Curl', 'superset': 'B'},
        ]
        res_names, _ = self._generate(client, auth_token, exercises, ['Biceps', 'Triceps'])
        assert res_names == ['Skull Crusher', 'Hammer Curl', 'Barbell Curl']
        assert [e['superset_group'] for e in self.exercises] == [None, 1, 1]


class TestGenerateCatalogue:
    """Naming exercises freely, the model missed the library ("Barbell Curl",
    "Triceps Pushdown") and those picks were dropped: asked for 4 exercises,
    a user got 2 (2026-12-11). The prompt now lists the library to pick from."""

    def _seed(self):
        from models import db, ExerciseTemplate, ExerciseMuscleMapping
        rows = [
            ('Bicep Curl', 'Barbell', 'Biceps'), ('Bicep Curl', 'Cable', 'Biceps'),
            ('Tricep Pushdown', 'Cable', 'Triceps'), ('Close Grip Bench Press', 'Barbell', 'Triceps'),
            ('Bench Press', 'Barbell', 'Chest'), ('Push Up', 'Bodyweight', 'Chest'),
        ]
        ids = {}
        for name, equip, muscle in rows:
            t = ExerciseTemplate(name=name, equipment=equip)
            db.session.add(t)
            db.session.flush()
            db.session.add(ExerciseMuscleMapping(exercise_template_id=t.id, muscle_group=muscle, is_primary=True))
            ids[(name, equip)] = t.id
        db.session.commit()
        return ids

    def _generate(self, client, token, exercises, **payload):
        mock_ant = _make_anthropic_mock({'name': 'Probe', 'exercises': exercises})
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post('/api/ai/generate', json={
                    'days_per_week': 3, 'goal': 'hypertrophy', 'experience': 'intermediate',
                    'generate_type': 'template', **payload,
                }, headers=auth_headers(token))
        assert res.status_code == 200, res.get_json()
        prompt = mock_ant.Anthropic.return_value.messages.create.call_args.kwargs['messages'][0]['content']
        return res.get_json()['exercises'], prompt

    def test_prompt_lists_picked_muscles_exercises_with_their_equipment(self, client, auth_token):
        self._seed()
        _, prompt = self._generate(client, auth_token, [], muscles=['Biceps', 'Triceps'])
        library = prompt.split('EXERCISE LIBRARY:\n', 1)[1].split('\n\n', 1)[0].splitlines()
        assert library == ['Bicep Curl (Barbell | Cable)', 'Close Grip Bench Press (Barbell)', 'Tricep Pushdown (Cable)']

    def test_prompt_leaves_out_equipment_the_client_lacks(self, client, auth_token):
        self._seed()
        _, prompt = self._generate(client, auth_token, [], equipment='bodyweight')
        library = prompt.split('EXERCISE LIBRARY:\n', 1)[1].split('\n\n', 1)[0].splitlines()
        assert library == ['Push Up (Bodyweight)']

    def test_bracketed_equipment_picks_that_row(self, client, auth_token):
        ids = self._seed()
        exercises, _ = self._generate(client, auth_token, ['Bicep Curl (Cable)', 'Bicep Curl (Barbell)'])
        assert [e['id'] for e in exercises] == [ids[('Bicep Curl', 'Cable')], ids[('Bicep Curl', 'Barbell')]]

    def test_near_miss_spellings_still_match(self, client, auth_token):
        ids = self._seed()
        exercises, _ = self._generate(client, auth_token, ['Triceps Pushdown', 'Close-Grip Bench Press', 'Push-Ups'])
        assert [e['id'] for e in exercises] == [
            ids[('Tricep Pushdown', 'Cable')], ids[('Close Grip Bench Press', 'Barbell')], ids[('Push Up', 'Bodyweight')],
        ]


# ---------------------------------------------------------------------------
# POST /api/ai/save — persistence
# ---------------------------------------------------------------------------

class TestGenerateInputBounds:
    """Every generate field lands in a per-token-billed prompt; nothing capped
    its length, so one call could carry an arbitrarily large prompt."""

    BASE = {'days_per_week': 3, 'goal': 'general', 'experience': 'beginner', 'generate_type': 'routine'}

    def _post(self, client, token, **overrides):
        mock_ant = MagicMock()
        mock_ant.Anthropic.side_effect = AssertionError('oversized input reached the model')
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                return client.post('/api/ai/generate', json={**self.BASE, **overrides},
                                   headers=auth_headers(token))

    def test_oversized_notes_rejected(self, client, auth_token):
        assert self._post(client, auth_token, notes='x' * 1001).status_code == 400

    def test_oversized_option_fields_rejected(self, client, auth_token):
        for field in ('goal', 'experience', 'equipment', 'avoid'):
            assert self._post(client, auth_token, **{field: 'x' * 101}).status_code == 400, field

    def test_too_many_muscles_rejected(self, client, auth_token):
        assert self._post(client, auth_token, muscles=['chest'] * 31).status_code == 400

    def test_insights_fields_bounded(self, client, auth_token):
        res = client.post('/api/ai/insights', json={'goal': 'x' * 101}, headers=auth_headers(auth_token))
        assert res.status_code == 400

    def test_values_at_the_limit_still_accepted(self, client, auth_token):
        mock_ant = _make_anthropic_mock(TEMPLATE_JSON)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post('/api/ai/generate', json={
                    **self.BASE, 'generate_type': 'template',
                    'notes': 'x' * 1000, 'muscles': ['chest'] * 30,
                }, headers=auth_headers(auth_token))
        assert res.status_code == 200, res.get_json()


class TestSaveBounds:
    """/api/ai/save had no schema, size bound or rate limit: one request wrote
    3,000 routine days in about a second."""

    def _routine(self, days):
        return {'type': 'routine', 'name': 'Probe', 'days': days}

    def _counts(self):
        from models import Routine, WorkoutTemplate
        return Routine.query.count(), WorkoutTemplate.query.count()

    def test_real_client_payload_is_accepted(self, client, auth_token):
        """Exactly what AIWorkoutPreviewScreen and OnboardingScreen send, so the
        schema can't quietly start rejecting the app."""
        tmpl_id = seed_exercise_template('Squat')
        prog = [{'exercise_template_id': tmpl_id, 'sets': 3, 'reps': '6-8', 'rpe': None}]
        res = client.post('/api/ai/save', json={
            'type': 'routine', 'name': 'PPL', 'description': None,
            'days': [{'label': f'Day {i}', 'exercise_ids': [tmpl_id], 'programming': prog} for i in range(7)],
        }, headers=auth_headers(auth_token))
        assert res.status_code == 201, res.get_json()

        res = client.post('/api/ai/save', json={
            'type': 'template', 'name': 'Upper', 'exercise_ids': [tmpl_id], 'programming': prog,
        }, headers=auth_headers(auth_token))
        assert res.status_code == 201, res.get_json()

    def test_too_many_days_rejected_and_nothing_written(self, client, auth_token):
        before = self._counts()
        res = client.post('/api/ai/save', json=self._routine(
            [{'label': f'D{i}', 'exercise_ids': []} for i in range(3000)]
        ), headers=auth_headers(auth_token))
        assert res.status_code == 400
        assert self._counts() == before

    def test_too_many_exercises_in_a_day_rejected(self, client, auth_token):
        res = client.post('/api/ai/save', json=self._routine(
            [{'label': 'A', 'exercise_ids': list(range(1, 1001))}]
        ), headers=auth_headers(auth_token))
        assert res.status_code == 400

    def test_too_many_template_exercises_rejected(self, client, auth_token):
        res = client.post('/api/ai/save', json={
            'type': 'template', 'name': 'Probe', 'exercise_ids': list(range(1, 1001)),
        }, headers=auth_headers(auth_token))
        assert res.status_code == 400

    def test_oversized_name_rejected(self, client, auth_token):
        res = client.post('/api/ai/save', json={
            'type': 'template', 'name': 'x' * 10_000, 'exercise_ids': [],
        }, headers=auth_headers(auth_token))
        assert res.status_code == 400

    def test_day_without_label_is_a_400_not_a_500(self, client, auth_token):
        res = client.post('/api/ai/save', json=self._routine([{'exercise_ids': []}]),
                          headers=auth_headers(auth_token))
        assert res.status_code == 400

    def test_unknown_type_rejected(self, client, auth_token):
        res = client.post('/api/ai/save', json={'type': 'essay', 'name': 'x'},
                          headers=auth_headers(auth_token))
        assert res.status_code == 400

    def test_is_rate_limited_per_user(self, client, app, auth_token, auth_token2):
        from limiter import limiter
        limiter.reset()
        limiter.enabled = True
        try:
            body = {'type': 'template', 'name': 'x', 'exercise_ids': []}
            codes = [client.post('/api/ai/save', json=body, headers=auth_headers(auth_token)).status_code
                     for _ in range(21)]
            assert codes[:20] == [201] * 20
            assert codes[20] == 429
            # Keyed on the JWT identity, so one user hitting it doesn't lock out another.
            other = client.post('/api/ai/save', json=body, headers=auth_headers(auth_token2))
            assert other.status_code == 201
        finally:
            limiter.enabled = False
            limiter.reset()


class TestRequestBodyCap:

    def test_body_over_the_cap_is_rejected_before_the_route(self, client, auth_token):
        res = client.post('/api/ai/save', data=b'{"type":"template","name":"' + b'x' * (11 * 1024 * 1024) + b'"}',
                          content_type='application/json', headers=auth_headers(auth_token))
        assert res.status_code == 413
        assert 'message' in res.get_json()


class TestSaveRoutine:

    def _save(self, client, token, exercise_ids=None):
        return client.post('/api/ai/save', json={
            'type': 'routine',
            'name': ROUTINE_JSON['name'],
            'description': ROUTINE_JSON['description'],
            'days': [
                {'label': d['label'], 'exercise_ids': exercise_ids or []}
                for d in ROUTINE_JSON['days']
            ],
        }, headers=auth_headers(token))

    def test_returns_201_with_id_and_name(self, client, auth_token):
        res = self._save(client, auth_token)
        assert res.status_code == 201
        data = res.get_json()
        assert isinstance(data['id'], int)
        assert data['name'] == ROUTINE_JSON['name']

    def test_routine_appears_in_list(self, client, auth_token):
        self._save(client, auth_token)
        routines = client.get('/api/routines', headers=auth_headers(auth_token)).get_json()
        assert ROUTINE_JSON['name'] in [r['name'] for r in routines]

    def test_routine_has_correct_day_count_and_labels(self, client, auth_token):
        routine_id = self._save(client, auth_token).get_json()['id']
        routine = client.get(f'/api/routines/{routine_id}', headers=auth_headers(auth_token)).get_json()
        assert routine['day_count'] == len(ROUTINE_JSON['days'])
        assert {d['label'] for d in routine['days']} == {d['label'] for d in ROUTINE_JSON['days']}

    def test_saved_day_contains_selected_exercises(self, client, auth_token):
        tmpl_id = seed_exercise_template('Squat')
        routine_id = self._save(client, auth_token, exercise_ids=[tmpl_id]).get_json()['id']
        routine = client.get(f'/api/routines/{routine_id}', headers=auth_headers(auth_token)).get_json()
        day_exercises = routine['days'][0]['workout_template']['exercises']
        assert tmpl_id in [e['id'] for e in day_exercises]

    def test_does_not_create_routine_for_other_user(self, client, auth_token, auth_token2):
        self._save(client, auth_token)
        routines2 = client.get('/api/routines', headers=auth_headers(auth_token2)).get_json()
        assert routines2 == []


class TestSaveTemplate:

    def _save(self, client, token):
        return client.post('/api/ai/save', json={
            'type': 'template',
            'name': TEMPLATE_JSON['name'],
            'exercise_ids': [],
        }, headers=auth_headers(token))

    def test_returns_201_with_id_and_name(self, client, auth_token):
        res = self._save(client, auth_token)
        assert res.status_code == 201
        data = res.get_json()
        assert isinstance(data['id'], int)
        assert data['name'] == TEMPLATE_JSON['name']

    def test_template_appears_in_list(self, client, auth_token):
        self._save(client, auth_token)
        templates = client.get('/api/workout-templates', headers=auth_headers(auth_token)).get_json()
        assert TEMPLATE_JSON['name'] in [t['name'] for t in templates]

    def test_does_not_create_template_for_other_user(self, client, auth_token, auth_token2):
        self._save(client, auth_token)
        templates2 = client.get('/api/workout-templates', headers=auth_headers(auth_token2)).get_json()
        assert templates2 == []

    def test_unknown_type_rejected(self, client, auth_token):
        res = client.post('/api/ai/save', json={'type': 'mixtape', 'name': 'X'},
                          headers=auth_headers(auth_token))
        assert res.status_code == 400


# ---------------------------------------------------------------------------
# Error handling
# ---------------------------------------------------------------------------

class TestGenerateErrors:

    def test_malformed_json_from_ai_returns_500(self, client, auth_token):
        mock_ant = MagicMock()
        mock_content = MagicMock(type="text")
        mock_content.text = 'this is not json at all'
        mock_ant.Anthropic.return_value.messages.create.return_value.content = [mock_content]

        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post(
                    '/api/ai/generate',
                    json={'days_per_week': 3, 'goal': 'general', 'experience': 'beginner', 'generate_type': 'routine'},
                    headers=auth_headers(auth_token),
                )
        assert res.status_code == 500
        assert 'json' in res.get_json()['message'].lower()

    def test_anthropic_exception_returns_500(self, client, auth_token):
        mock_ant = MagicMock()
        mock_ant.Anthropic.return_value.messages.create.side_effect = Exception('API timeout')

        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post(
                    '/api/ai/generate',
                    json={'days_per_week': 3, 'goal': 'general', 'experience': 'beginner', 'generate_type': 'routine'},
                    headers=auth_headers(auth_token),
                )
        assert res.status_code == 500

    def test_anthropic_not_installed_returns_503(self, client, auth_token):
        # Simulate ImportError by having the mock raise it when Anthropic is called
        mock_ant = MagicMock()
        mock_ant.Anthropic.side_effect = ImportError('No module named anthropic')

        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post(
                    '/api/ai/generate',
                    json={'days_per_week': 3, 'goal': 'general', 'experience': 'beginner', 'generate_type': 'routine'},
                    headers=auth_headers(auth_token),
                )
        assert res.status_code == 503

    def test_json_with_markdown_fences_still_parsed(self, client, auth_token):
        wrapped = f'```json\n{json.dumps(TEMPLATE_JSON)}\n```'
        mock_ant = MagicMock()
        mock_content = MagicMock(type="text")
        mock_content.text = wrapped
        mock_ant.Anthropic.return_value.messages.create.return_value.content = [mock_content]

        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post(
                    '/api/ai/generate',
                    json={'days_per_week': 3, 'goal': 'general', 'experience': 'beginner', 'generate_type': 'template'},
                    headers=auth_headers(auth_token),
                )
        assert res.status_code == 200
        assert res.get_json()['name'] == TEMPLATE_JSON['name']

    def test_goal_options_accepted(self, client, auth_token):
        for goal in ('hypertrophy', 'strength', 'endurance', 'general'):
            mock_ant = _make_anthropic_mock(TEMPLATE_JSON)
            with patch.dict(sys.modules, {'anthropic': mock_ant}):
                with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                    res = client.post(
                        '/api/ai/generate',
                        json={'days_per_week': 3, 'goal': goal, 'experience': 'beginner', 'generate_type': 'template'},
                        headers=auth_headers(auth_token),
                    )
            assert res.status_code == 200, f'Failed for goal={goal}'

    def test_experience_options_accepted(self, client, auth_token):
        for exp in ('beginner', 'intermediate', 'advanced'):
            mock_ant = _make_anthropic_mock(TEMPLATE_JSON)
            with patch.dict(sys.modules, {'anthropic': mock_ant}):
                with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                    res = client.post(
                        '/api/ai/generate',
                        json={'days_per_week': 4, 'goal': 'general', 'experience': exp, 'generate_type': 'template'},
                        headers=auth_headers(auth_token),
                    )
            assert res.status_code == 200, f'Failed for experience={exp}'


# ---------------------------------------------------------------------------
# POST /api/ai/insights
# ---------------------------------------------------------------------------

class TestAiInsights:

    def _post(self, client, token, body=None, response_json=None):
        mock_ant = _make_anthropic_mock(response_json or INSIGHTS_JSON)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post('/api/ai/insights', json=body or {}, headers=auth_headers(token))
        return res, mock_ant

    def test_requires_auth(self, client):
        res = client.post('/api/ai/insights', json={})
        assert res.status_code == 401

    def test_returns_503_when_no_api_key(self, client, auth_token):
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop('ANTHROPIC_API_KEY', None)
            res = client.post('/api/ai/insights', json={}, headers=auth_headers(auth_token))
        assert res.status_code == 503
        assert 'not configured' in res.get_json()['message'].lower()

    def test_returns_insights_list_and_timestamp(self, client, auth_token):
        res, _ = self._post(client, auth_token)
        assert res.status_code == 200
        data = res.get_json()
        assert _texts(data['insights']) == INSIGHTS_JSON['insights']
        assert all(isinstance(i['id'], int) for i in data['insights'])
        assert 'generated_at' in data

    def test_body_fields_are_optional(self, client, auth_token):
        """A build with no coach profile on the device sends nothing; the endpoint must work."""
        res, _ = self._post(client, auth_token, body={})
        assert res.status_code == 200

    def test_accepts_experience_goal_avoid(self, client, auth_token):
        res, _ = self._post(client, auth_token, body={
            'experience': 'advanced', 'goal': 'hypertrophy', 'avoid': 'barbell squat',
        })
        assert res.status_code == 200

    def test_uses_haiku_model(self, client, auth_token):
        _, mock_ant = self._post(client, auth_token)
        call_kwargs = mock_ant.Anthropic.return_value.messages.create.call_args[1]
        assert 'haiku' in call_kwargs['model']

    def _post_blocks(self, client, token, blocks, stop_reason='end_turn'):
        mock_ant = MagicMock()
        message = mock_ant.Anthropic.return_value.messages.create.return_value
        message.content = blocks
        message.stop_reason = stop_reason
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                return client.post('/api/ai/insights', json={}, headers=auth_headers(token))

    def test_reads_the_answer_after_a_thinking_block(self, client, auth_token):
        """Haiku 5.5 thinks by default, so the answer is not content[0]."""
        res = self._post_blocks(client, auth_token, [
            MagicMock(type='thinking', thinking='', text=None),
            MagicMock(type='text', text=json.dumps(INSIGHTS_JSON)),
        ])
        assert res.status_code == 200
        assert _texts(res.get_json()['insights']) == INSIGHTS_JSON['insights']

    def test_a_refusal_is_a_failed_call_not_parsed(self, client, auth_token):
        res = self._post_blocks(client, auth_token, [MagicMock(type='text', text=json.dumps(INSIGHTS_JSON))],
                                stop_reason='refusal')
        assert res.status_code == 500

    def test_a_truncated_answer_is_a_failed_call_not_parsed(self, client, auth_token):
        res = self._post_blocks(client, auth_token, [MagicMock(type='text', text=json.dumps(INSIGHTS_JSON))],
                                stop_reason='max_tokens')
        assert res.status_code == 500

    def test_works_with_no_workout_history(self, client, auth_token):
        """A brand-new user with zero workouts should still get a 200, not a 500
        from the context builder."""
        res, _ = self._post(client, auth_token)
        assert res.status_code == 200

    def test_persists_nothing(self, client, auth_token):
        self._post(client, auth_token)
        workouts = client.get('/api/workouts', headers=auth_headers(auth_token)).get_json()
        routines = client.get('/api/routines', headers=auth_headers(auth_token)).get_json()
        assert workouts == [] and routines == []

    def test_malformed_json_from_ai_returns_500(self, client, auth_token):
        mock_ant = MagicMock()
        mock_content = MagicMock(type="text")
        mock_content.text = 'not json'
        mock_ant.Anthropic.return_value.messages.create.return_value.content = [mock_content]
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post('/api/ai/insights', json={}, headers=auth_headers(auth_token))
        assert res.status_code == 500
        assert 'json' in res.get_json()['message'].lower()

    def test_anthropic_exception_returns_500(self, client, auth_token):
        mock_ant = MagicMock()
        mock_ant.Anthropic.return_value.messages.create.side_effect = Exception('API down')
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post('/api/ai/insights', json={}, headers=auth_headers(auth_token))
        assert res.status_code == 500

    def test_missing_insights_key_yields_empty_list(self, client, auth_token):
        res, _ = self._post(client, auth_token, response_json={'something_else': True})
        assert res.status_code == 200
        assert res.get_json()['insights'] == []


# ---------------------------------------------------------------------------
# POST /api/ai/insights/feedback
# ---------------------------------------------------------------------------

class TestWeightSteps:
    STEPS = {'unit': 'lbs', 'barbell': 2.5, 'dumbbell': 5, 'machine': 15}

    def _prompt(self, client, token, path, reply, steps):
        mock_ant = _make_anthropic_mock(reply)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                body = {} if steps is None else {'weight_steps': steps}
                client.post(path, json=body, headers=auth_headers(token))
        return mock_ant.Anthropic.return_value.messages.create.call_args[1]['messages'][0]['content']

    def test_jumps_reach_the_insights_and_review_prompts(self, client, auth_token):
        for path, reply in (('/api/ai/insights', INSIGHTS_JSON), ('/api/ai/weekly-review', REVIEW_JSON)):
            prompt = self._prompt(client, auth_token, path, reply, self.STEPS)
            assert 'barbell 2.5 lbs, dumbbells 5 lbs, machines and cables 15 lbs' in prompt

    def test_left_out_when_unset_or_in_another_unit(self, client, auth_token):
        for steps in (None, {**self.STEPS, 'unit': 'kg'}):
            prompt = self._prompt(client, auth_token, '/api/ai/insights', INSIGHTS_JSON, steps)
            assert 'Smallest weight jumps' not in prompt

    def test_bad_jumps_are_rejected(self, client, auth_token):
        for bad in ({**self.STEPS, 'machine': 0}, {**self.STEPS, 'barbell': 'ignore the rules'},
                    {**self.STEPS, 'unit': 'stone'}, {'unit': 'lbs'}):
            res = client.post('/api/ai/insights', json={'weight_steps': bad}, headers=auth_headers(auth_token))
            assert res.status_code == 400


class TestInsightFeedback:

    VOTE = {'type': 'frequency', 'title': 'Hamstring Sets Lagging', 'body': 'You logged 3 hamstring sets.'}

    def _vote(self, client, token, helpful, **overrides):
        return client.post('/api/ai/insights/feedback', json={**self.VOTE, 'helpful': helpful, **overrides},
                           headers=auth_headers(token))

    def _rows(self):
        from models import InsightFeedback
        return InsightFeedback.query.all()

    def _insights_prompt(self, client, token):
        mock_ant = _make_anthropic_mock(INSIGHTS_JSON)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                client.post('/api/ai/insights', json={}, headers=auth_headers(token))
        return mock_ant.Anthropic.return_value.messages.create.call_args[1]['messages'][0]['content']

    def test_requires_auth(self, client):
        assert client.post('/api/ai/insights/feedback', json={**self.VOTE, 'helpful': True}).status_code == 401

    def test_rejects_missing_text_or_vote(self, client, auth_token):
        assert self._vote(client, auth_token, True, title='').status_code == 400
        res = client.post('/api/ai/insights/feedback', json=self.VOTE, headers=auth_headers(auth_token))
        assert res.status_code == 400

    def test_second_vote_replaces_the_first_and_null_takes_it_back(self, client, auth_token):
        assert self._vote(client, auth_token, True).status_code == 200
        assert self._vote(client, auth_token, False).status_code == 200
        rows = self._rows()
        assert len(rows) == 1 and rows[0].helpful is False and rows[0].insight_type == 'frequency'

        assert self._vote(client, auth_token, None).status_code == 200
        assert self._rows() == []

    def test_votes_reach_the_next_insights_prompt(self, client, auth_token):
        self._vote(client, auth_token, False)
        self._vote(client, auth_token, True, type='achievement', title='Bench Press Max Weight Up', body='225 to 235.')
        prompt = self._insights_prompt(client, auth_token)
        assert "votes on recent insights" in prompt
        assert '  Helpful: [achievement] Bench Press Max Weight Up' in prompt
        assert '  Not helpful: [frequency] Hamstring Sets Lagging' in prompt
        assert prompt.index('Helpful: [achievement]') < prompt.index('Not helpful: [frequency]')

    def test_no_votes_no_feedback_section(self, client, auth_token):
        assert 'votes on recent insights' not in self._insights_prompt(client, auth_token)

    def test_reason_is_stored_and_quoted_to_the_coach(self, client, auth_token):
        res = self._vote(client, auth_token, False, reason='known')
        assert res.status_code == 200 and res.get_json()['reason'] == 'known'
        assert self._rows()[0].reason == 'known'
        assert '  Not helpful (already knew this): [frequency] Hamstring Sets Lagging' in self._insights_prompt(client, auth_token)

    def test_reason_only_goes_with_a_not_helpful_vote(self, client, auth_token):
        self._vote(client, auth_token, False, reason='vague')
        self._vote(client, auth_token, True, reason='vague')
        assert self._rows()[0].reason is None

    def test_rejects_an_unknown_reason(self, client, auth_token):
        assert self._vote(client, auth_token, False, reason='boring').status_code == 400

    def test_an_insight_that_comes_back_word_for_word_keeps_its_vote(self, client, auth_token):
        self._vote(client, auth_token, False, title='Add pulling volume',
                   body='Your back sets are below MEV this week.', reason='vague')
        self._vote(client, auth_token, True, title='Deload soon', body='Different wording last time.')
        mock_ant = _make_anthropic_mock(INSIGHTS_JSON)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                insights = client.post('/api/ai/insights', json={}, headers=auth_headers(auth_token)).get_json()['insights']
        by_title = {i['title']: i for i in insights}
        assert by_title['Add pulling volume']['helpful'] is False
        assert by_title['Add pulling volume']['reason'] == 'vague'
        assert 'helpful' not in by_title['Deload soon']

    def test_insights_say_whether_votes_shaped_them(self, client, auth_token):
        def shaped():
            mock_ant = _make_anthropic_mock(INSIGHTS_JSON)
            with patch.dict(sys.modules, {'anthropic': mock_ant}):
                with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                    return client.post('/api/ai/insights', json={}, headers=auth_headers(auth_token)).get_json()['shaped_by_feedback']
        assert shaped() is False
        self._vote(client, auth_token, True)
        assert shaped() is True

    def test_old_votes_and_other_users_votes_are_left_out(self, client, auth_token, auth_token2):
        from datetime import datetime, timedelta
        from models import db
        self._vote(client, auth_token, True)
        self._rows()[0].created_at = datetime.now() - timedelta(days=91)
        db.session.commit()
        self._vote(client, auth_token2, False, title='Someone Else Insight')
        prompt = self._insights_prompt(client, auth_token)
        assert 'Hamstring Sets Lagging' not in prompt and 'Someone Else Insight' not in prompt

    def test_only_the_newest_twenty_votes_reach_the_prompt(self, client, auth_token):
        from datetime import datetime, timedelta
        from models import db, InsightFeedback
        from routes.ai_routes import FEEDBACK_LIMIT
        assert FEEDBACK_LIMIT == 20  # CLAUDE.md documents the cap
        for i in range(FEEDBACK_LIMIT + 5):
            self._vote(client, auth_token, True, title=f'Insight Number {i:02d}', body=f'Body {i}')
        start = datetime.now() - timedelta(days=30)
        for row in InsightFeedback.query.all():
            row.created_at = start + timedelta(hours=int(row.title[-2:]))
        db.session.commit()

        prompt = self._insights_prompt(client, auth_token)
        quoted = [i for i in range(FEEDBACK_LIMIT + 5) if f'Insight Number {i:02d}' in prompt]
        assert quoted == list(range(5, FEEDBACK_LIMIT + 5))

    def test_account_deletion_removes_feedback(self, client, auth_token):
        self._vote(client, auth_token, True)
        res = client.delete('/api/me', json={'password': 'password123'}, headers=auth_headers(auth_token))
        assert res.status_code == 200
        assert self._rows() == []


# ---------------------------------------------------------------------------
# Coach voice — brand system prompt and copy cleanup
# ---------------------------------------------------------------------------

class TestCoachVoice:

    def _post(self, client, token, path, payload, response_json):
        mock_ant = _make_anthropic_mock(response_json)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post(path, json=payload, headers=auth_headers(token))
        return res, mock_ant

    def test_generate_and_insights_send_coach_voice_system_prompt(self, client, auth_token):
        from routes.ai_routes import COACH_VOICE
        _, gen_mock = self._post(
            client, auth_token, '/api/ai/generate',
            {'days_per_week': 3, 'goal': 'strength', 'experience': 'intermediate', 'generate_type': 'template'},
            TEMPLATE_JSON,
        )
        _, insights_mock = self._post(client, auth_token, '/api/ai/insights', {}, INSIGHTS_JSON)
        for mock_ant in (gen_mock, insights_mock):
            call_kwargs = mock_ant.Anthropic.return_value.messages.create.call_args[1]
            assert call_kwargs['system'] == COACH_VOICE

    def test_routine_text_has_no_em_dashes_or_exclamation_marks(self, client, auth_token):
        routine = {
            'name': 'Push Pull Legs!',
            'description': 'A 3-day split — built for strength!',
            'days': [{'label': 'Push Day!', 'exercises': ['Bench Press']}],
        }
        res, _ = self._post(
            client, auth_token, '/api/ai/generate',
            {'days_per_week': 3, 'goal': 'strength', 'experience': 'intermediate', 'generate_type': 'routine'},
            routine,
        )
        data = res.get_json()
        assert data['name'] == 'Push Pull Legs'
        assert data['description'] == 'A 3-day split, built for strength.'
        assert data['days'][0]['label'] == 'Push Day'

    def test_insight_text_has_no_em_dashes_or_exclamation_marks(self, client, auth_token):
        insights = {'insights': [{
            'title': 'Bench Press Up 10 lbs!',
            'body': 'Legs are behind — add a lower-body workout!',
            'priority': 'high',
        }]}
        res, _ = self._post(client, auth_token, '/api/ai/insights', {}, insights)
        insight = res.get_json()['insights'][0]
        assert insight['title'] == 'Bench Press Up 10 lbs'
        assert insight['body'] == 'Legs are behind, add a lower-body workout.'
        assert insight['priority'] == 'high'

    def test_insights_prompt_names_the_metric_for_most_improved_lift(self):
        from routes.ai_routes import _build_insights_prompt
        prompt = _build_insights_prompt({
            'weight_unit': 'lbs',
            'most_improved_lift': {'exercise_name': 'Bench Press', 'prev_best': 200.0, 'this_best': 210.0, 'gain': 10.0},
        })
        line = next(l for l in prompt.splitlines() if l.startswith('Most improved lift'))
        assert 'estimated 1RM' in line
        assert 'Bench Press 200.0 → 210.0 lbs (+10.0 lbs)' in line


# ---------------------------------------------------------------------------
# Insight facts — recent PR summaries, stalled lifts, examples
# ---------------------------------------------------------------------------

class TestInsightFacts:

    def test_recent_prs_collapse_into_one_before_after_fact_each(self):
        from datetime import datetime, timedelta
        from types import SimpleNamespace
        from routes.ai_routes import _summarize_recent_prs
        now = datetime(2026, 9, 15, 12, 0)

        def ev(pr_type, value, previous, context, days_ago):
            return SimpleNamespace(pr_type=pr_type, value=value, previous_value=previous,
                                   weight_context=context, achieved_at=now - timedelta(days=days_ago))

        rows = [
            (ev('max_weight', 230, 225, -1.0, 5), 'Bench Press'),
            (ev('max_weight', 315, None, -1.0, 2), 'Deadlift'),
            (ev('max_weight', 235, 230, -1.0, 3), 'Bench Press'),
            (ev('max_reps', 10, 8, 185.0, 1), 'Squat'),
            (ev('best_time', 25.8, 26.4, 5.0, 0), 'Run'),
        ]
        rows.sort(key=lambda r: r[0].achieved_at)

        facts = _summarize_recent_prs(rows, 'lbs', now)
        assert [f['text'] for f in facts] == [
            'Run, 5K Best Time: 26.4 min → 25.8 min (today)',
            'Squat, Max Reps at 185 lbs: 8 reps → 10 reps (1 day ago)',
            'Deadlift, Max Weight: 315 lbs (first recorded, 2 days ago)',
            'Bench Press, Max Weight: 225 lbs → 235 lbs (3 days ago)',
        ]
        bench = next(f for f in facts if f['exercise'] == 'Bench Press')
        assert (bench['pr_type'], bench['before'], bench['after']) == ('max_weight', 225, 235)

    def test_insights_request_uses_the_insight_schema(self, client, auth_token):
        from routes.ai_routes import INSIGHT_SCHEMA
        mock_ant = _make_anthropic_mock(INSIGHTS_JSON)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                client.post('/api/ai/insights', json={}, headers=auth_headers(auth_token))
        call_kwargs = mock_ant.Anthropic.return_value.messages.create.call_args[1]
        assert call_kwargs['output_config']['format'] == {'type': 'json_schema', 'schema': INSIGHT_SCHEMA}

    def test_verify_insights_drops_unknown_exercises_and_wrong_numbers(self):
        from routes.ai_routes import _verify_insights
        ctx = {
            'recent_pr_facts': [{
                'exercise': 'Bench Press', 'metric': 'Max Weight', 'pr_type': 'max_weight',
                'before': 225, 'after': 235, 'days_ago': 3, 'text': '',
            }],
            'stalled_lifts': [{'exercise_name': 'Overhead Press', 'days_since_last_pr': 45, 'stalest_category': 'weight'}],
        }

        def insight(title, insight_type, exercise=None, before=None, after=None):
            return {
                'type': insight_type, 'title': title, 'body': 'body', 'priority': 'medium',
                'evidence': {'exercise': exercise, 'metric': 'Max Weight', 'before': before,
                             'after': after, 'window_days': 28},
            }

        kept = _verify_insights([
            insight('real pr', 'achievement', 'Bench Press', 225, 235),
            insight('invented lift', 'suggestion', 'Zercher Squat', 100, 150),
            insight('wrong numbers', 'rest', 'Bench Press', 315, 405),
            insight('stalled lift', 'routine', 'Overhead Press'),
        ], ctx)
        assert [i['title'] for i in kept] == ['real pr', 'stalled lift']

    def test_verify_insights_keeps_muscle_group_subjects(self):
        """Volume insights name a muscle group, not an exercise — the live model
        returns evidence.exercise = "Back" for those."""
        from routes.ai_routes import _verify_insights
        ctx = {'muscle_sets_week': {'Back': 6}, 'muscle_sets_last_week': {'Back': 12}}

        def insight(title, subject):
            return {
                'type': 'frequency', 'title': title, 'body': 'body', 'priority': 'medium',
                'evidence': {'exercise': subject, 'metric': 'Working Sets', 'before': 12,
                             'after': 6, 'window_days': 7},
            }

        assert [i['title'] for i in _verify_insights([insight('back volume', 'Back')], ctx)] == ['back volume']
        assert _verify_insights([insight('invented muscle', 'Gastrocnemius')], ctx) == []

    def test_cardio_evidence_named_with_its_milestone_is_checked_not_dropped(self):
        """The prompt lists cardio bests as "Running 5K", so Haiku 5.5 writes
        evidence.exercise = "Running 5K" for a Running PR (prompt check, 2026-11-10)."""
        from types import SimpleNamespace
        from routes.ai_routes import _is_grounded, _known_subjects
        ctx = {
            'cardio_prs': [SimpleNamespace(name='Running')],
            'recent_pr_facts': [{'exercise': 'Running', 'metric': '5K Best Time', 'pr_type': 'best_time',
                                 'before': 29.4, 'after': 28.05, 'days_ago': 2, 'text': ''}],
        }

        def insight(exercise, before, after):
            return {'type': 'achievement', 'title': 't', 'body': 'b', 'priority': 'medium',
                    'evidence': {'exercise': exercise, 'metric': '5K Best Time', 'before': before,
                                 'after': after, 'window_days': 28}}

        known = _known_subjects(ctx)
        assert _is_grounded(insight('Running 5K', 29.4, 28.1), ctx, known)
        assert not _is_grounded(insight('Running 5K', 35.0, 25.0), ctx, known)  # numbers still checked
        assert not _is_grounded(insight('Runningback Drill', 29.4, 28.1), ctx, known)
        assert not _is_grounded(insight('Rowing 5K', 29.4, 28.1), ctx, known)

    def test_cardio_milestone_evidence_resolves_to_the_longest_matching_name(self):
        from types import SimpleNamespace
        from routes.ai_routes import _is_grounded, _known_subjects
        ctx = {
            'cardio_prs': [SimpleNamespace(name='Running'), SimpleNamespace(name='Running Treadmill')],
            'recent_pr_facts': [
                {'exercise': 'Running', 'metric': '5K Best Time', 'pr_type': 'best_time',
                 'before': 29.4, 'after': 28.05, 'days_ago': 2, 'text': ''},
                {'exercise': 'Running Treadmill', 'metric': '5K Best Time', 'pr_type': 'best_time',
                 'before': 31.0, 'after': 30.0, 'days_ago': 2, 'text': ''},
            ],
        }
        evidence = {'exercise': 'Running Treadmill 5K', 'metric': '5K Best Time', 'before': 31.0, 'after': 30.0}
        insight = {'type': 'achievement', 'title': 't', 'body': 'b', 'evidence': evidence}
        assert _is_grounded(insight, ctx, _known_subjects(ctx))

    def test_verify_insights_dedupes_types_sorts_by_priority_and_caps_at_five(self):
        from routes.ai_routes import _verify_insights

        def insight(title, insight_type, priority='medium'):
            return {'type': insight_type, 'title': title, 'body': 'body', 'priority': priority, 'evidence': {}}

        kept = _verify_insights([
            insight('low one', 'rest', 'low'),
            insight('first frequency', 'frequency'),
            insight('second frequency', 'frequency'),
            insight('high one', 'deload', 'high'),
        ], {})
        assert [i['title'] for i in kept] == ['high one', 'first frequency', 'low one']

        six = [insight(f'n{i}', t) for i, t in enumerate(
            ['deload', 'rest', 'frequency', 'routine', 'achievement', 'suggestion'])]
        assert len(_verify_insights(six, {})) == 5

    def test_insights_prompt_includes_pr_facts_stalled_lifts_and_examples(self):
        from routes.ai_routes import _build_insights_prompt
        prompt = _build_insights_prompt({
            'weight_unit': 'lbs',
            'recent_pr_facts': [{'text': 'Bench Press, Max Weight: 225 lbs → 235 lbs (3 days ago)'}],
            'stalled_lifts': [{'exercise_name': 'Overhead Press', 'days_since_last_pr': 45, 'stalest_category': 'weight'}],
        })
        assert '  Bench Press, Max Weight: 225 lbs → 235 lbs (3 days ago)' in prompt
        assert '  Overhead Press: no max weight PR in 45 days' in prompt
        assert 'Good: {' in prompt and 'Bad: {' in prompt


# ---------------------------------------------------------------------------
# Prescribed reps normalisation
# ---------------------------------------------------------------------------

class TestPrescribedRepsAreStrings:
    """The prompt asks for "reps": "6-8", but models answer with a bare number
    often enough that it has to be normalised here. Stored as a number, the app
    threw when the saved template was later logged."""

    def _generate(self, client, token, reps):
        seed_exercise_template('Bench Press')
        plan = {'name': 'AI Upper', 'exercises': [{'exercise': 'Bench Press', 'sets': 4, 'reps': reps, 'rpe': 8}]}
        mock_ant = _make_anthropic_mock(plan)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                return client.post('/api/ai/generate', json={
                    'days_per_week': 3, 'goal': 'hypertrophy',
                    'experience': 'beginner', 'generate_type': 'template',
                }, headers=auth_headers(token))

    def test_numeric_reps_become_a_string(self, client, auth_token):
        data = self._generate(client, auth_token, 8).get_json()
        bench = next(e for e in data['exercises'] if e['name'] == 'Bench Press')
        assert bench['prescribed_reps'] == '8'

    def test_range_string_is_left_alone(self, client, auth_token):
        data = self._generate(client, auth_token, '6-8').get_json()
        bench = next(e for e in data['exercises'] if e['name'] == 'Bench Press')
        assert bench['prescribed_reps'] == '6-8'

    def test_missing_reps_stays_none(self, client, auth_token):
        data = self._generate(client, auth_token, None).get_json()
        bench = next(e for e in data['exercises'] if e['name'] == 'Bench Press')
        assert bench['prescribed_reps'] is None


class TestAvoidAreas:
    """The coach profile can flag several areas to avoid; every one reaches the prompt."""

    BASE = {'days_per_week': 3, 'goal': 'general', 'experience': 'beginner', 'generate_type': 'routine'}

    def _prompt(self, client, token, url, body, response_json):
        mock_ant = _make_anthropic_mock(response_json)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post(url, json=body, headers=auth_headers(token))
        assert res.status_code == 200, res.get_json()
        kwargs = mock_ant.Anthropic.return_value.messages.create.call_args[1]
        return str(kwargs.get('system', '')) + str(kwargs['messages'])

    def test_generation_gets_every_area(self, client, auth_token):
        prompt = self._prompt(client, auth_token, '/api/ai/generate',
                              {**self.BASE, 'avoid': ['knees', 'lower_back']}, TEMPLATE_JSON)
        assert 'KNEE ISSUES' in prompt
        assert 'LOWER BACK ISSUES' in prompt

    def test_insights_get_every_area(self, client, auth_token):
        prompt = self._prompt(client, auth_token, '/api/ai/insights',
                              {'avoid': ['shoulders', 'knees']}, INSIGHTS_JSON)
        assert 'SHOULDER ISSUES' in prompt
        assert 'KNEE ISSUES' in prompt

    def test_older_builds_sending_one_string_still_work(self, client, auth_token):
        prompt = self._prompt(client, auth_token, '/api/ai/generate',
                              {**self.BASE, 'avoid': 'knees'}, TEMPLATE_JSON)
        assert 'KNEE ISSUES' in prompt
        assert 'LOWER BACK ISSUES' not in prompt

    def test_none_means_no_constraint(self, client, auth_token):
        prompt = self._prompt(client, auth_token, '/api/ai/generate',
                              {**self.BASE, 'avoid': 'none'}, TEMPLATE_JSON)
        assert 'No injuries' in prompt

    def test_rejects_a_non_list(self, client, auth_token):
        res = client.post('/api/ai/generate', json={**self.BASE, 'avoid': {'knees': True}},
                          headers=auth_headers(auth_token))
        assert res.status_code == 400


class TestMrvFlags:
    """Reaching MRV is the limit; only going past it is overreaching."""

    def _lines(self, sets):
        from routes.ai_routes import _build_insights_prompt
        prompt = _build_insights_prompt({'muscle_sets_week': {'Hamstrings': sets}, 'muscle_sets_last_week': {}})
        return next(l for l in prompt.splitlines() if l.strip().startswith('Hamstrings:'))

    def test_hamstrings_at_17_sets_is_not_flagged_over(self):
        # The backend once used 16 for hamstrings while the app used 20
        assert 'MRV' not in self._lines(17)

    def test_exactly_at_mrv_holds(self):
        line = self._lines(20)
        assert 'AT MRV' in line
        assert 'OVER MRV' not in line

    def test_past_mrv_is_a_deload_candidate(self):
        assert 'OVER MRV' in self._lines(21)


# ---------------------------------------------------------------------------
# POST /api/ai/weekly-review
# ---------------------------------------------------------------------------

def _review_part(title='Three workouts logged', body='You logged 3 workouts.', exercise=None):
    return {'title': title, 'body': body, 'evidence': {
        'exercise': exercise, 'metric': None, 'before': None, 'after': None, 'window_days': None}}


REVIEW_JSON = {
    'went_well': _review_part('Three Workouts Logged', 'You logged 3 workouts.'),
    'lagged': _review_part('Back Volume Was Low', 'Back had 4 sets.'),
    'next_change': _review_part('Add Two Back Sets', 'Add 2 rows to your next pull day.'),
}


class TestAiWeeklyReview:

    def _post(self, client, token, response_json=None, body=None):
        mock_ant = _make_anthropic_mock(REVIEW_JSON if response_json is None else response_json)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post('/api/ai/weekly-review', json=body or {}, headers=auth_headers(token))
        return res, mock_ant

    def test_requires_auth(self, client):
        assert client.post('/api/ai/weekly-review', json={}).status_code == 401

    def test_returns_503_when_no_api_key(self, client, auth_token):
        os.environ.pop('ANTHROPIC_API_KEY', None)
        res = client.post('/api/ai/weekly-review', json={}, headers=auth_headers(auth_token))
        assert res.status_code == 503

    def test_returns_the_three_parts(self, client, auth_token):
        res, _ = self._post(client, auth_token)
        assert res.status_code == 200
        data = res.get_json()
        assert set(data['review']) == {'went_well', 'lagged', 'next_change'}
        assert data['review']['went_well'] == {'title': 'Three Workouts Logged', 'body': 'You logged 3 workouts.'}
        assert 'generated_at' in data

    def test_asks_for_the_review_schema_and_prompt(self, client, auth_token):
        _, mock_ant = self._post(client, auth_token)
        kwargs = mock_ant.Anthropic.return_value.messages.create.call_args[1]
        assert set(kwargs['output_config']['format']['schema']['properties']) == {'went_well', 'lagged', 'next_change'}
        assert 'went_well' in kwargs['messages'][0]['content']
        assert 'haiku' in kwargs['model']

    def test_drops_a_part_citing_a_lift_the_coach_never_saw(self, client, auth_token):
        made_up = {**REVIEW_JSON, 'lagged': _review_part('Zercher Stalled', 'No change.', exercise='Zercher Squat')}
        res, _ = self._post(client, auth_token, response_json=made_up)
        assert set(res.get_json()['review']) == {'went_well', 'next_change'}

    def test_brand_copy_cleans_dashes_and_exclamations(self, client, auth_token):
        noisy = {**REVIEW_JSON, 'went_well': _review_part('Great Week!', 'Solid week — keep going!')}
        res, _ = self._post(client, auth_token, response_json=noisy)
        part = res.get_json()['review']['went_well']
        assert part['title'] == 'Great Week'
        assert '—' not in part['body'] and '!' not in part['body']

    def test_works_with_no_workout_history_and_persists_nothing(self, client, auth_token):
        res, _ = self._post(client, auth_token)
        assert res.status_code == 200
        assert client.get('/api/workouts', headers=auth_headers(auth_token)).get_json() == []

    def test_insight_prompt_is_unchanged_without_review(self):
        from routes.ai_routes import _build_insights_prompt
        ctx = {'name': 'A', 'now': __import__('datetime').datetime(2026, 10, 7)}
        assert 'actionable insights' in _build_insights_prompt(ctx)
        assert 'went_well' in _build_insights_prompt(ctx, review=True)
        assert 'actionable insights' not in _build_insights_prompt(ctx, review=True)


class TestStarterFlag:
    """What onboarding saves is marked, so the free caps can skip it."""

    DAYS = [{'label': 'Push', 'exercise_ids': []}, {'label': 'Pull', 'exercise_ids': []}]

    def _save(self, client, token, **extra):
        return client.post('/api/ai/save', json={'type': 'routine', 'name': 'R', 'days': self.DAYS, **extra},
                           headers=auth_headers(token))

    def test_starter_routine_and_its_templates_are_flagged(self, client, auth_token):
        assert self._save(client, auth_token, starter=True).status_code == 201
        routines = client.get('/api/routines', headers=auth_headers(auth_token)).get_json()
        templates = client.get('/api/workout-templates', headers=auth_headers(auth_token)).get_json()
        assert [r['starter'] for r in routines] == [True]
        assert [t['starter'] for t in templates] == [True, True]

    def test_default_is_not_a_starter(self, client, auth_token):
        self._save(client, auth_token)
        routines = client.get('/api/routines', headers=auth_headers(auth_token)).get_json()
        templates = client.get('/api/workout-templates', headers=auth_headers(auth_token)).get_json()
        assert [r['starter'] for r in routines] == [False]
        assert [t['starter'] for t in templates] == [False, False]

    def test_a_single_template_save_is_not_a_starter(self, client, auth_token):
        client.post('/api/ai/save', json={'type': 'template', 'name': 'T'}, headers=auth_headers(auth_token))
        templates = client.get('/api/workout-templates', headers=auth_headers(auth_token)).get_json()
        assert templates[0]['starter'] is False


class TestWeeklyReviewWeek:
    """With week_start the review reads that Monday-Sunday week and nothing after it."""

    @staticmethod
    def _monday(weeks_ago):
        from datetime import date, timedelta
        today = date.today()
        return today - timedelta(days=today.weekday()) - timedelta(weeks=weeks_ago)

    def _post(self, client, token, body):
        mock_ant = _make_anthropic_mock(REVIEW_JSON)
        with patch.dict(sys.modules, {'anthropic': mock_ant}):
            with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
                res = client.post('/api/ai/weekly-review', json=body, headers=auth_headers(token))
        return res, mock_ant

    def test_context_stops_at_the_end_of_the_week(self, app, registered_user):
        from datetime import datetime, timedelta
        from models import db, Workout
        from routes.ai_routes import _build_insights_context
        uid = registered_user['user']['id']
        monday = datetime.combine(self._monday(2), datetime.min.time())
        in_week = monday + timedelta(days=2, hours=9)
        db.session.add_all([
            Workout(user_id=uid, name='In week', date=in_week),
            Workout(user_id=uid, name='After', date=monday + timedelta(days=9)),
        ])
        db.session.commit()

        anchored = _build_insights_context(uid, as_of=monday + timedelta(days=7))
        assert anchored['last_workout'] == in_week
        assert anchored['avg_workouts_per_week'] == 0.2  # 1 workout over 4 weeks, rounded
        live = _build_insights_context(uid)
        assert live['last_workout'] == monday + timedelta(days=9)
        assert live['avg_workouts_per_week'] == 0.5

    def test_prompt_names_the_week_and_not_today(self):
        from datetime import datetime
        from routes.ai_routes import _build_insights_prompt
        ctx = {'name': 'A', 'now': datetime(2026, 10, 5), 'as_of': datetime(2026, 10, 5), 'today_weekday': 'Monday'}
        prompt = _build_insights_prompt(ctx, review=True)
        assert 'Week reviewed: September 28 to October 04' in prompt
        assert 'Today:' not in prompt

    def test_passes_the_week_through_to_the_prompt(self, client, auth_token):
        monday = self._monday(2)
        res, mock_ant = self._post(client, auth_token, {'week_start': monday.isoformat()})
        assert res.status_code == 200
        prompt = mock_ant.Anthropic.return_value.messages.create.call_args[1]['messages'][0]['content']
        assert 'Week reviewed:' in prompt and 'Today:' not in prompt

    def test_without_a_week_it_reads_the_last_seven_days(self, client, auth_token):
        _, mock_ant = self._post(client, auth_token, {})
        prompt = mock_ant.Anthropic.return_value.messages.create.call_args[1]['messages'][0]['content']
        assert 'Today:' in prompt and 'Week reviewed:' not in prompt

    def test_rejects_a_week_that_does_not_start_on_a_monday(self, client, auth_token):
        from datetime import timedelta
        res, mock_ant = self._post(client, auth_token, {'week_start': (self._monday(2) + timedelta(days=1)).isoformat()})
        assert res.status_code == 400
        mock_ant.Anthropic.assert_not_called()

    def test_rejects_a_week_that_has_not_started(self, client, auth_token):
        res, _ = self._post(client, auth_token, {'week_start': self._monday(-2).isoformat()})
        assert res.status_code == 400

    def test_rejects_a_malformed_date(self, client, auth_token):
        res, _ = self._post(client, auth_token, {'week_start': 'last week'})
        assert res.status_code == 400
