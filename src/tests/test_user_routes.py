"""
Tests for user routes:
  GET    /api/me
  PATCH  /api/me
  POST   /api/me/avatar
  DELETE /api/me
"""
import io
import os
import pytest


def auth_headers(token):
    return {'Authorization': f'Bearer {token}'}


@pytest.fixture
def tmp_static(app, tmp_path, monkeypatch):
    """Redirect the app's static folder so avatar uploads land in a temp dir."""
    monkeypatch.setattr(app, 'static_folder', str(tmp_path), raising=False)
    return tmp_path


def _img_bytes(size=64):
    return io.BytesIO(b'\xff\xd8\xff' + b'0' * size)


# ---------------------------------------------------------------------------
# GET /api/me
# ---------------------------------------------------------------------------

class TestGetCurrentUser:

    def test_returns_user_profile(self, client, auth_token, registered_user):
        res = client.get('/api/me', headers=auth_headers(auth_token))
        assert res.status_code == 200
        data = res.get_json()
        assert data['email'] == 'test@example.com'
        assert data['username'] == 'testuser'

    def test_requires_auth(self, client):
        res = client.get('/api/me')
        assert res.status_code == 401

    def test_does_not_embed_workout_history(self, client, auth_token):
        # Loaded on every launch and cached whole in AsyncStorage; history comes from paged /api/workouts
        client.post('/api/workouts', json={
            'workoutName': 'Push Day', 'notes': '', 'duration': 45, 'exercises': []
        }, headers=auth_headers(auth_token))
        res = client.get('/api/me', headers=auth_headers(auth_token))
        assert 'workouts' not in res.get_json()


# ---------------------------------------------------------------------------
# PATCH /api/me
# ---------------------------------------------------------------------------

class TestUpdateUserInfo:

    def test_update_name(self, client, auth_token):
        res = client.patch('/api/me', json={'name': 'Griffin'}, headers=auth_headers(auth_token))
        assert res.status_code == 200
        assert res.get_json()['name'] == 'Griffin'

    def test_update_bio(self, client, auth_token):
        res = client.patch('/api/me', json={'bio': 'Lifting since 2020'}, headers=auth_headers(auth_token))
        assert res.status_code == 200
        assert res.get_json()['bio'] == 'Lifting since 2020'

    def test_update_weight_unit_to_kg(self, client, auth_token):
        res = client.patch('/api/me', json={'weight_unit': 'kg'}, headers=auth_headers(auth_token))
        assert res.status_code == 200
        assert res.get_json()['weight_unit'] == 'kg'

    def test_invalid_weight_unit_rejected(self, client, auth_token):
        res = client.patch('/api/me', json={'weight_unit': 'stones'}, headers=auth_headers(auth_token))
        assert res.status_code == 400
        assert 'message' in res.get_json()

    def test_update_bodyweight(self, client, auth_token):
        res = client.patch('/api/me', json={'bodyweight': 185.5}, headers=auth_headers(auth_token))
        assert res.status_code == 200
        assert res.get_json()['bodyweight'] == 185.5

    def test_update_height(self, client, auth_token):
        res = client.patch('/api/me', json={'height': 72.0}, headers=auth_headers(auth_token))
        assert res.status_code == 200
        assert res.get_json()['height'] == 72.0

    def test_blank_name_stored_as_none(self, client, auth_token):
        res = client.patch('/api/me', json={'name': '   '}, headers=auth_headers(auth_token))
        assert res.status_code == 200
        assert res.get_json()['name'] is None

    def test_update_profile_pic_url(self, client, auth_token):
        res = client.patch('/api/me', json={'profile_pic_url': 'https://example.com/pic.jpg'}, headers=auth_headers(auth_token))
        assert res.status_code == 200
        assert res.get_json()['profile_pic_url'] == 'https://example.com/pic.jpg'

    def test_partial_update_does_not_clear_other_fields(self, client, auth_token):
        client.patch('/api/me', json={'name': 'Griffin'}, headers=auth_headers(auth_token))
        client.patch('/api/me', json={'bio': 'Athlete'}, headers=auth_headers(auth_token))
        res = client.get('/api/me', headers=auth_headers(auth_token))
        data = res.get_json()
        assert data['name'] == 'Griffin'
        assert data['bio'] == 'Athlete'

    def test_partial_update_does_not_clear_gender(self, client, auth_token):
        # Settings' unit toggle PATCHes weight_unit alone. gender used to carry a
        # load_default, so marshmallow injected it as None and the route wiped it,
        # locking the user out of the Strength and Endurance scores.
        h = auth_headers(auth_token)
        assert client.patch('/api/me', json={'gender': 'female'}, headers=h).status_code == 200
        client.patch('/api/me', json={'weight_unit': 'kg'}, headers=h)
        assert client.get('/api/me', headers=h).get_json()['gender'] == 'female'

    def test_explicit_null_still_clears_gender(self, client, auth_token):
        h = auth_headers(auth_token)
        client.patch('/api/me', json={'gender': 'male'}, headers=h)
        res = client.patch('/api/me', json={'gender': None}, headers=h)
        assert res.status_code == 200
        assert res.get_json()['gender'] is None

    def test_requires_auth(self, client):
        res = client.patch('/api/me', json={'name': 'Hacker'})
        assert res.status_code == 401


# ---------------------------------------------------------------------------
# POST /api/me/avatar
# ---------------------------------------------------------------------------

class TestUploadAvatar:

    def _upload(self, client, token, filename='me.jpg', data=None):
        return client.post(
            '/api/me/avatar',
            data={'avatar': (data or _img_bytes(), filename)},
            content_type='multipart/form-data', headers=auth_headers(token),
        )

    def test_requires_auth(self, client, tmp_static):
        res = client.post('/api/me/avatar',
                          data={'avatar': (_img_bytes(), 'me.jpg')},
                          content_type='multipart/form-data')
        assert res.status_code == 401

    def test_upload_success_returns_url_and_persists_path(self, client, auth_token, tmp_static):
        me_id = client.get('/api/me', headers=auth_headers(auth_token)).get_json()['id']
        res = self._upload(client, auth_token)
        assert res.status_code == 200
        # the stored path shows up on the profile
        me = client.get('/api/me', headers=auth_headers(auth_token)).get_json()
        path = me['profile_pic_url']
        assert res.get_json()['avatar_url'].endswith(path)
        filename = path.rsplit('/', 1)[1]
        assert path == f'/static/avatars/{filename}'
        assert os.path.isfile(tmp_static / 'avatars' / filename)

    def test_filename_is_not_guessable_from_the_user_id(self, client, auth_token, tmp_static):
        """/static is public; `{id}.jpg` let anyone fetch every user's photo by counting."""
        me_id = client.get('/api/me', headers=auth_headers(auth_token)).get_json()['id']
        self._upload(client, auth_token)
        self._upload(client, auth_token)
        (filename,) = os.listdir(tmp_static / 'avatars')
        assert filename != f'{me_id}.jpg'
        stem = filename.rsplit('.', 1)[0]
        assert stem.startswith(f'{me_id}_') and len(stem) >= len(f'{me_id}_') + 20

    def test_a_forged_profile_pic_url_cannot_delete_another_users_avatar(
            self, client, auth_token, auth_token2, tmp_static):
        """profile_pic_url is client-writable, so it must never pick the file to delete."""
        self._upload(client, auth_token2)
        (theirs,) = os.listdir(tmp_static / 'avatars')
        client.patch('/api/me', json={'profile_pic_url': f'/static/avatars/{theirs}'},
                     headers=auth_headers(auth_token))
        self._upload(client, auth_token)
        client.delete('/api/me', headers=auth_headers(auth_token))
        assert (tmp_static / 'avatars' / theirs).exists()

    def test_missing_file_returns_400(self, client, auth_token, tmp_static):
        res = client.post('/api/me/avatar', data={}, content_type='multipart/form-data',
                          headers=auth_headers(auth_token))
        assert res.status_code == 400

    def test_disallowed_extension_returns_400(self, client, auth_token, tmp_static):
        res = self._upload(client, auth_token, filename='avatar.gif')
        assert res.status_code == 400
        assert 'not allowed' in res.get_json()['message'].lower()

    def test_oversized_file_returns_400(self, client, auth_token, tmp_static):
        big = io.BytesIO(b'0' * (5 * 1024 * 1024 + 1))
        res = self._upload(client, auth_token, data=big)
        assert res.status_code == 400
        assert 'large' in res.get_json()['message'].lower()

    def test_new_upload_replaces_old_extension(self, client, auth_token, tmp_static):
        me_id = client.get('/api/me', headers=auth_headers(auth_token)).get_json()['id']
        self._upload(client, auth_token, filename='first.jpg')
        self._upload(client, auth_token, filename='second.png')
        (avatar,) = os.listdir(tmp_static / 'avatars')  # the .jpg was removed
        assert avatar.startswith(f'{me_id}_') and avatar.endswith('.png')

    def test_legacy_predictable_avatar_is_cleaned_up(self, client, auth_token, tmp_static):
        me_id = client.get('/api/me', headers=auth_headers(auth_token)).get_json()['id']
        (tmp_static / 'avatars').mkdir(exist_ok=True)
        (tmp_static / 'avatars' / f'{me_id}.jpg').write_bytes(b'old')
        self._upload(client, auth_token)
        assert not (tmp_static / 'avatars' / f'{me_id}.jpg').exists()

    def test_avatar_is_per_user(self, client, auth_token, auth_token2, tmp_static):
        self._upload(client, auth_token)
        me2 = client.get('/api/me', headers=auth_headers(auth_token2)).get_json()
        assert me2['profile_pic_url'] in (None, '')


# ---------------------------------------------------------------------------
# DELETE /api/me
# ---------------------------------------------------------------------------

def _build_full_account(client, token):
    """Create one of every user-owned record type via the API.
    Returns the custom exercise template id."""
    h = auth_headers(token)
    res = client.post('/api/exercises', json={
        'name': 'Custom Press', 'equipment': 'Barbell', 'muscle_group': 'Chest',
    }, headers=h)
    assert res.status_code == 201
    ex_id = res.get_json()['id']

    res = client.post('/api/workouts', json={
        'workoutName': 'Push Day',
        'exercises': [{
            'name': 'Custom Press', 'exercise_template_id': ex_id,
            'sets': [{'reps': 8, 'weight': 100}, {'reps': 5, 'weight': 120}],
        }],
    }, headers=h)
    assert res.status_code == 201

    res = client.post('/api/workout-templates', json={
        'name': 'Push Template', 'exercise_template_ids': [ex_id],
    }, headers=h)
    assert res.status_code == 201
    template_id = res.get_json()['id']

    res = client.post('/api/routines', json={
        'name': 'My Routine',
        'days': [{'label': 'Day 1', 'workout_template_id': template_id}],
    }, headers=h)
    assert res.status_code == 201
    routine_id = res.get_json()['id']
    client.post(f'/api/routines/{routine_id}/activate', headers=h)

    client.post('/api/bodyweight', json={'weight': 180}, headers=h)
    client.post('/api/measurements', json={'waist': 32}, headers=h)
    client.post('/api/me/device-token', json={'token': 'ExponentPushToken[x]', 'platform': 'ios'}, headers=h)
    return ex_id


class TestDeviceToken:

    def _tokens(self, app):
        from models import DeviceToken
        with app.app_context():
            return sorted((t.user_id, t.token) for t in DeviceToken.query.all())

    def test_delete_removes_only_the_callers_token(self, client, app, auth_token, auth_token2):
        client.post('/api/me/device-token', json={'token': 'tok-a', 'platform': 'ios'}, headers=auth_headers(auth_token))
        client.post('/api/me/device-token', json={'token': 'tok-b', 'platform': 'ios'}, headers=auth_headers(auth_token2))
        res = client.delete('/api/me/device-token', headers=auth_headers(auth_token))
        assert res.status_code == 200
        assert [tok for _, tok in self._tokens(app)] == ['tok-b']

    def test_a_token_another_account_still_holds_moves_to_the_new_account(self, client, app, auth_token, auth_token2):
        # User 1 logged out offline, so their row survived; user 2 signs in on the same phone.
        client.post('/api/me/device-token', json={'token': 'same-phone', 'platform': 'ios'}, headers=auth_headers(auth_token))
        res = client.post('/api/me/device-token', json={'token': 'same-phone', 'platform': 'ios'}, headers=auth_headers(auth_token2))
        assert res.status_code == 200
        tokens = self._tokens(app)
        assert len(tokens) == 1
        user2_id = client.get('/api/me', headers=auth_headers(auth_token2)).get_json()['id']
        assert tokens[0] == (user2_id, 'same-phone')

    def test_re_registering_your_own_token_keeps_one_row(self, client, app, auth_token):
        for _ in range(2):
            client.post('/api/me/device-token', json={'token': 'tok-a', 'platform': 'ios'}, headers=auth_headers(auth_token))
        assert len(self._tokens(app)) == 1


class TestDeleteAccount:

    def test_requires_auth(self, client):
        res = client.delete('/api/me')
        assert res.status_code == 401

    def test_delete_user_with_full_data_succeeds(self, client, auth_token, registered_user):
        _build_full_account(client, auth_token)
        res = client.delete('/api/me', headers=auth_headers(auth_token))
        assert res.status_code == 200

    def test_login_fails_after_delete(self, client, auth_token):
        _build_full_account(client, auth_token)
        client.delete('/api/me', headers=auth_headers(auth_token))
        res = client.post('/api/login', json={
            'email': 'test@example.com', 'password': 'password123',
        })
        assert res.status_code == 401

    def test_all_owned_rows_removed(self, client, auth_token, registered_user):
        from models import (
            User, Workout, Exercise, Set, PersonalRecord, DeviceToken,
            BodyweightLog, BodyMeasurement, Routine, RoutineDay,
            WorkoutTemplate, WorkoutTemplateExercise, ExerciseTemplate,
            ExerciseMuscleMapping, PREvent,
        )
        user_id = registered_user['user']['id']
        ex_id = _build_full_account(client, auth_token)
        # Sanity: PRs were created from the workout
        assert PersonalRecord.query.filter_by(user_id=user_id).count() > 0
        assert PREvent.query.filter_by(user_id=user_id).count() > 0

        res = client.delete('/api/me', headers=auth_headers(auth_token))
        assert res.status_code == 200

        assert User.query.get(user_id) is None
        assert Workout.query.filter_by(user_id=user_id).count() == 0
        assert Exercise.query.count() == 0
        assert Set.query.count() == 0
        assert PersonalRecord.query.filter_by(user_id=user_id).count() == 0
        assert PREvent.query.filter_by(user_id=user_id).count() == 0
        assert DeviceToken.query.filter_by(user_id=user_id).count() == 0
        assert BodyweightLog.query.filter_by(user_id=user_id).count() == 0
        assert BodyMeasurement.query.filter_by(user_id=user_id).count() == 0
        assert Routine.query.filter_by(user_id=user_id).count() == 0
        assert RoutineDay.query.count() == 0
        assert WorkoutTemplate.query.filter_by(user_id=user_id).count() == 0
        assert WorkoutTemplateExercise.query.count() == 0
        assert ExerciseTemplate.query.get(ex_id) is None
        assert ExerciseMuscleMapping.query.filter_by(exercise_template_id=ex_id).count() == 0

    def test_other_users_data_untouched(self, client, auth_token, auth_token2):
        _build_full_account(client, auth_token)
        h2 = auth_headers(auth_token2)
        client.post('/api/workouts', json={
            'workoutName': 'User2 Day',
            'exercises': [{'name': 'Squat', 'sets': [{'reps': 5, 'weight': 200}]}],
        }, headers=h2)

        client.delete('/api/me', headers=auth_headers(auth_token))

        res = client.get('/api/workouts', headers=h2)
        workouts = res.get_json()
        assert len(workouts) == 1
        assert workouts[0]['name'] == 'User2 Day'

    def _upload_photo(self, client, token):
        res = client.post('/api/progress-photos', data={
            'photo': (_img_bytes(), 'progress.jpg'),
        }, content_type='multipart/form-data', headers=auth_headers(token))
        assert res.status_code == 201
        return os.path.basename(res.get_json()['photo_url'])

    def test_progress_photo_files_removed(self, client, auth_token, tmp_static):
        names = [self._upload_photo(client, auth_token) for _ in range(2)]
        photos_dir = tmp_static / 'progress_photos'
        assert all((photos_dir / n).exists() for n in names)

        assert client.delete('/api/me', headers=auth_headers(auth_token)).status_code == 200
        assert not any((photos_dir / n).exists() for n in names)

    def test_other_users_photo_files_kept(self, client, auth_token, auth_token2, tmp_static):
        self._upload_photo(client, auth_token)
        theirs = self._upload_photo(client, auth_token2)

        client.delete('/api/me', headers=auth_headers(auth_token))
        assert (tmp_static / 'progress_photos' / theirs).exists()
        res = client.get('/api/progress-photos', headers=auth_headers(auth_token2))
        assert len(res.get_json()) == 1

    def test_avatar_file_removed(self, client, auth_token, tmp_static):
        res = client.post('/api/me/avatar', data={
            'avatar': (_img_bytes(), 'me.jpg'),
        }, content_type='multipart/form-data', headers=auth_headers(auth_token))
        assert res.status_code in (200, 201), res.get_json()
        avatars = list((tmp_static / 'avatars').iterdir())
        assert avatars

        client.delete('/api/me', headers=auth_headers(auth_token))
        assert not any(p.exists() for p in avatars)


# ---------------------------------------------------------------------------
# GET /api/me/export
# ---------------------------------------------------------------------------

class TestExportAllData:

    def test_requires_auth(self, client):
        assert client.get('/api/me/export').status_code == 401

    def test_contains_every_record_type(self, client, auth_token):
        _build_full_account(client, auth_token)
        res = client.get('/api/me/export', headers=auth_headers(auth_token))
        assert res.status_code == 200
        assert 'attachment' in res.headers['Content-Disposition']
        data = res.get_json()

        assert data['profile']['email']
        workout = data['workouts'][0]
        assert workout['name'] == 'Push Day'
        assert [s['weight'] for s in workout['exercises'][0]['sets']] == [100, 120]
        assert [t['name'] for t in data['workout_templates']] == ['Push Template']
        assert [r['name'] for r in data['routines']] == ['My Routine']
        assert [e['name'] for e in data['custom_exercises']] == ['Custom Press']
        assert [b['weight'] for b in data['bodyweight_logs']] == [180]
        assert data['body_measurements'][0]['waist'] == 32
        assert data['personal_records'] and data['pr_history']

    def test_never_includes_credentials(self, client, auth_token):
        _build_full_account(client, auth_token)
        body = client.get('/api/me/export', headers=auth_headers(auth_token)).get_data(as_text=True)
        assert 'password' not in body
        assert 'otp' not in body
        assert 'token' not in body

    def test_contains_only_own_data(self, client, auth_token, auth_token2):
        _build_full_account(client, auth_token)
        data = client.get('/api/me/export', headers=auth_headers(auth_token2)).get_json()
        for key in ('workouts', 'workout_templates', 'routines', 'custom_exercises',
                    'bodyweight_logs', 'body_measurements', 'personal_records', 'pr_history'):
            assert data[key] == [], key


# ---------------------------------------------------------------------------
# PATCH /api/me — weight unit switch converts stored data
# ---------------------------------------------------------------------------

def _setup_lbs_user_with_data(client, token):
    """lbs user with one workout (100 lb x8, 120 lb x5) and a 200 lb bodyweight log."""
    h = auth_headers(token)
    res = client.post('/api/exercises', json={
        'name': 'Bench X', 'equipment': 'Barbell', 'muscle_group': 'Chest',
    }, headers=h)
    ex_id = res.get_json()['id']
    client.post('/api/workouts', json={
        'workoutName': 'W',
        'exercises': [{
            'name': 'Bench X', 'exercise_template_id': ex_id,
            'sets': [{'reps': 8, 'weight': 100}, {'reps': 5, 'weight': 120}],
        }],
    }, headers=h)
    client.post('/api/bodyweight', json={'weight': 200}, headers=h)
    return ex_id


class TestWeightUnitConversion:

    def _set_weights(self, client, token):
        res = client.get('/api/workouts?include_exercises=true', headers=auth_headers(token))
        sets = res.get_json()[0]['exercises'][0]['sets']
        return sorted(s['weight'] for s in sets)

    def test_switch_to_kg_converts_set_weights(self, client, auth_token):
        _setup_lbs_user_with_data(client, auth_token)
        res = client.patch('/api/me', json={'weight_unit': 'kg'}, headers=auth_headers(auth_token))
        assert res.status_code == 200
        # Converted values snap to the nearest 0.5 kg: 45.36 → 45.5, 54.43 → 54.5
        assert self._set_weights(client, auth_token) == [45.5, 54.5]

    def test_switch_to_kg_converts_prs(self, client, auth_token, registered_user):
        from models import PersonalRecord
        user_id = registered_user['user']['id']
        _setup_lbs_user_with_data(client, auth_token)
        client.patch('/api/me', json={'weight_unit': 'kg'}, headers=auth_headers(auth_token))

        max_weight = PersonalRecord.query.filter_by(user_id=user_id, pr_type='max_weight').first()
        assert max_weight.value == 54.5   # 54.43 kg snapped to nearest 0.5
        est_1rm = PersonalRecord.query.filter_by(user_id=user_id, pr_type='estimated_1rm').first()
        assert est_1rm.value == 63.5      # 140 lbs e1RM → 63.50 kg
        max_reps = PersonalRecord.query.filter_by(user_id=user_id, pr_type='max_reps')\
            .order_by(PersonalRecord.weight_context).first()
        assert max_reps.weight_context == 45.5
        assert max_reps.value == 8  # reps are not weights — must not be scaled

    def test_switch_to_kg_converts_bodyweight_and_logs(self, client, auth_token):
        _setup_lbs_user_with_data(client, auth_token)
        client.patch('/api/me', json={'weight_unit': 'kg'}, headers=auth_headers(auth_token))
        me = client.get('/api/me', headers=auth_headers(auth_token)).get_json()
        # 200 lbs → 90.72 kg → not near a half → whole number 91
        assert me['bodyweight'] == 91.0
        logs = client.get('/api/bodyweight', headers=auth_headers(auth_token)).get_json()
        assert logs[0]['weight'] == 91.0

    def test_round_trip_restores_whole_pounds(self, client, auth_token):
        # The whole-number bias keeps round-trips stable:
        # 100 → 45.5 kg → 100.31 → 100; 120 → 54.5 kg → 120.15 → 120
        _setup_lbs_user_with_data(client, auth_token)
        client.patch('/api/me', json={'weight_unit': 'kg'}, headers=auth_headers(auth_token))
        client.patch('/api/me', json={'weight_unit': 'lbs'}, headers=auth_headers(auth_token))
        assert self._set_weights(client, auth_token) == [100.0, 120.0]

    def test_switch_converts_body_measurements_between_in_and_cm(self, client, auth_token):
        h = auth_headers(auth_token)
        client.post('/api/measurements', json={'waist': 32, 'right_arm': 15.5}, headers=h)
        client.patch('/api/me', json={'weight_unit': 'kg'}, headers=h)
        row = client.get('/api/measurements', headers=h).get_json()[0]
        assert row['waist'] == 81.3       # 81.28 cm to the tenth
        assert row['right_arm'] == 39.4
        assert row['chest'] is None       # blanks stay blank
        client.patch('/api/me', json={'weight_unit': 'lbs'}, headers=h)
        row = client.get('/api/measurements', headers=h).get_json()[0]
        assert row['waist'] == 32.0
        assert row['right_arm'] == 15.5

    def test_same_unit_patch_is_noop(self, client, auth_token):
        _setup_lbs_user_with_data(client, auth_token)
        client.patch('/api/me', json={'weight_unit': 'lbs'}, headers=auth_headers(auth_token))
        assert self._set_weights(client, auth_token) == [100, 120]

    def test_bodyweight_in_same_patch_not_double_converted(self, client, auth_token):
        _setup_lbs_user_with_data(client, auth_token)
        res = client.patch('/api/me', json={'weight_unit': 'kg', 'bodyweight': 90},
                           headers=auth_headers(auth_token))
        assert res.get_json()['bodyweight'] == 90

    def test_switch_to_lbs_rounds_to_nearest_half_lb(self, client, auth_token):
        from models import PersonalRecord
        h = auth_headers(auth_token)
        client.patch('/api/me', json={'weight_unit': 'kg', 'bodyweight': 80}, headers=h)
        res = client.post('/api/exercises', json={
            'name': 'Bench Y', 'equipment': 'Barbell', 'muscle_group': 'Chest',
        }, headers=h)
        ex_id = res.get_json()['id']
        client.post('/api/workouts', json={
            'workoutName': 'W',
            'exercises': [{
                'name': 'Bench Y', 'exercise_template_id': ex_id,
                # 40 kg → 88.18 lbs → 88.0; 43.3 kg → 95.46 lbs → 95.5
                'sets': [{'reps': 5, 'weight': 40}, {'reps': 3, 'weight': 43.3}],
            }],
        }, headers=h)

        res = client.patch('/api/me', json={'weight_unit': 'lbs'}, headers=h)
        assert res.status_code == 200
        # 80 kg → 176.37 lbs → nearest half is 176.5
        assert res.get_json()['bodyweight'] == 176.5
        assert self._set_weights(client, auth_token) == [88.0, 95.5]

        max_weight = PersonalRecord.query.filter_by(pr_type='max_weight').first()
        assert max_weight.value == 95.5

    def test_total_volume_stat_follows_the_unit_after_switch(self, client, auth_token):
        # Same tonnage, reported in the new unit: it used to come back as the
        # same lbs number, which the app then labelled kg
        _setup_lbs_user_with_data(client, auth_token)
        before = client.get('/api/stats/profile', headers=auth_headers(auth_token)).get_json()['total_volume']
        client.patch('/api/me', json={'weight_unit': 'kg'}, headers=auth_headers(auth_token))
        after = client.get('/api/stats/profile', headers=auth_headers(auth_token)).get_json()['total_volume']
        # 0.5 kg snapping shifts per-set weights slightly — stays within ~1%
        assert after == pytest.approx(before * 0.45359237, rel=0.01)

    def _log_ride(self, client, token, tid, distance_km, duration_min, elevation, max_speed):
        res = client.post('/api/workouts', json={'workoutName': 'Ride', 'exercises': [{
            'name': 'Cycling', 'exercise_template_id': tid, 'exercise_type': 'cardio',
            'sets': [{'cardio_duration': duration_min, 'distance': distance_km, 'distance_unit': 'km',
                      'elevation_gain': elevation, 'max_speed': max_speed}],
        }]}, headers=auth_headers(token))
        assert res.status_code == 201

    def test_ride_records_and_sets_survive_a_round_trip_unit_switch(self, client, auth_token, registered_user):
        from models import PersonalRecord, PREvent, Set
        user_id = registered_user['user']['id']
        h = auth_headers(auth_token)
        _setup_lbs_user_with_data(client, auth_token)
        tid = client.post('/api/exercises', json={
            'name': 'Cycling', 'muscle_group': 'Legs', 'exercise_type': 'cardio',
        }, headers=h).get_json()['id']
        self._log_ride(client, auth_token, tid, 30, 75, 420, 41.3)
        # Longer, faster and higher, so every ride record is beaten and has a previous_value
        self._log_ride(client, auth_token, tid, 45, 100, 610, 52.7)

        def snapshot():
            prs = sorted((p.pr_type, p.weight_context, p.value) for p in
                         PersonalRecord.query.filter_by(exercise_template_id=tid).all())
            events = sorted((e.pr_type, e.weight_context, e.value, e.previous_value) for e in
                            PREvent.query.filter_by(exercise_template_id=tid).all())
            sets = sorted((s.distance, s.cardio_duration, s.elevation_gain, s.max_speed)
                          for s in Set.query.filter(Set.max_speed.isnot(None)).all())
            return prs, events, sets

        prs, events, sets = snapshot()
        assert {'longest_distance', 'max_elevation', 'best_time', 'best_distance'} <= {p[0] for p in prs}
        assert any(e[0] == 'longest_distance' and e[3] == pytest.approx(30) for e in events)
        assert any(e[0] == 'max_elevation' and e[3] == pytest.approx(420) for e in events)
        assert any(e[0] == 'best_time' and e[3] is not None for e in events)
        assert sets == [(30, 75, 420, 41.3), (45, 100, 610, 52.7)]
        before = (prs, events, sets)

        client.patch('/api/me', json={'weight_unit': 'kg'}, headers=h)
        assert PersonalRecord.query.filter_by(user_id=user_id, pr_type='max_weight').first().value == 54.5
        assert snapshot() == before

        client.patch('/api/me', json={'weight_unit': 'lbs'}, headers=h)
        assert PersonalRecord.query.filter_by(user_id=user_id, pr_type='max_weight').first().value == 120
        assert snapshot() == before
