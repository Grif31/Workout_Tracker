"""The daily ceiling on what all users together spend on the AI routes."""
import os
import sys
from datetime import datetime, timedelta
from unittest.mock import patch

import pytest

from models import db, AiCallLog, User
from tests.test_ai_routes import _make_anthropic_mock, INSIGHTS_JSON, REVIEW_JSON, ROUTINE_JSON
from utils import ai_client

HAIKU = 'claude-haiku-4-5-20251001'
GENERATE = {'days_per_week': 3, 'goal': 'general', 'experience': 'beginner', 'generate_type': 'routine'}
ROUTES = [
    ('/api/ai/generate', GENERATE, ROUTINE_JSON),
    ('/api/ai/insights', {}, INSIGHTS_JSON),
    ('/api/ai/weekly-review', {}, REVIEW_JSON),
]


def log_spend(app, dollars, when=None, user_id=None):
    """One logged call costing `dollars` at Haiku's output price ($5 / M)."""
    with app.app_context():
        db.session.add(AiCallLog(endpoint='insights', model=HAIKU, output_tokens=int(dollars * 200_000),
                                 latency_ms=10, ok=True, created_at=when or datetime.now(), user_id=user_id))
        db.session.commit()


def make_paying(app, username='testuser'):
    """What the RevenueCat webhook does for a subscriber; returns their id."""
    with app.app_context():
        user = User.query.filter_by(username=username).first()
        user.is_premium = True
        db.session.commit()
        return user.id


def post(client, token, path, body, response_json):
    mock_ant = _make_anthropic_mock(response_json)
    with patch.dict(sys.modules, {'anthropic': mock_ant}):
        with patch.dict(os.environ, {'ANTHROPIC_API_KEY': 'fake-key'}):
            res = client.post(path, json=body, headers={'Authorization': f'Bearer {token}'})
    return res, mock_ant.Anthropic.return_value.messages.create


class TestSpentToday:

    def test_adds_up_todays_calls_at_list_price(self, app):
        log_spend(app, 1.5)
        log_spend(app, 2.0)
        with app.app_context():
            assert ai_client.spent_today() == pytest.approx(3.5)

    def test_yesterday_does_not_count(self, app):
        log_spend(app, 50, when=datetime.now() - timedelta(days=1))
        with app.app_context():
            assert ai_client.spent_today() == 0
            assert ai_client.daily_budget_spent() is False

    def test_the_ceiling_comes_from_the_environment(self, app, monkeypatch):
        log_spend(app, 6)
        with app.app_context():
            assert ai_client.daily_budget_spent() is False
            monkeypatch.setenv('AI_DAILY_BUDGET_USD', '5')
            assert ai_client.daily_budget_spent() is True
            monkeypatch.setenv('AI_DAILY_BUDGET_USD', 'lots')
            assert ai_client.daily_budget_usd() == ai_client.DEFAULT_DAILY_BUDGET_USD


class TestRoutesStopAtTheCeiling:

    @pytest.mark.parametrize('path,body,response_json', ROUTES)
    def test_refuses_without_calling_the_model_once_today_is_spent(self, client, auth_token, app, path, body, response_json):
        log_spend(app, ai_client.DEFAULT_DAILY_BUDGET_USD)
        res, create = post(client, auth_token, path, body, response_json)
        assert res.status_code == 503
        assert res.get_json()['budget_spent'] is True
        create.assert_not_called()

    @pytest.mark.parametrize('path,body,response_json', ROUTES)
    def test_answers_normally_under_the_ceiling(self, client, auth_token, app, path, body, response_json):
        log_spend(app, ai_client.DEFAULT_DAILY_BUDGET_USD - 1)
        res, create = post(client, auth_token, path, body, response_json)
        assert res.status_code == 200
        create.assert_called_once()


class TestPaidReserve:
    """Unpaid accounts may spend only AI_FREE_BUDGET_SHARE of the budget, so
    throwaway signups can't spend what subscribers need."""

    def test_reserves_nothing_by_default(self, app, registered_user):
        log_spend(app, ai_client.DEFAULT_DAILY_BUDGET_USD - 1)
        with app.app_context():
            assert ai_client.free_budget_share() == 1.0
            assert ai_client.daily_budget_spent(user=User.query.first()) is False

    def test_unpaid_accounts_stop_at_their_share_and_subscribers_keep_the_rest(self, app, monkeypatch, auth_token, auth_token2):
        monkeypatch.setenv('AI_FREE_BUDGET_SHARE', '0.5')
        payer_id = make_paying(app, 'testuser')
        log_spend(app, ai_client.DEFAULT_DAILY_BUDGET_USD / 2)  # by accounts since deleted: unpaid
        with app.app_context():
            assert ai_client.daily_budget_spent(user=User.query.filter_by(username='testuser2').first()) is True
            assert ai_client.daily_budget_spent(user=db.session.get(User, payer_id)) is False

    def test_a_subscribers_spend_does_not_use_up_the_unpaid_share(self, app, monkeypatch, auth_token, auth_token2):
        monkeypatch.setenv('AI_FREE_BUDGET_SHARE', '0.5')
        payer_id = make_paying(app, 'testuser')
        log_spend(app, ai_client.DEFAULT_DAILY_BUDGET_USD * 0.75, user_id=payer_id)
        with app.app_context():
            assert ai_client.spent_today(unpaid_only=True) == 0
            assert ai_client.daily_budget_spent(user=User.query.filter_by(username='testuser2').first()) is False

    def test_subscribers_still_stop_at_the_whole_budget(self, app, monkeypatch, auth_token):
        monkeypatch.setenv('AI_FREE_BUDGET_SHARE', '0.5')
        payer_id = make_paying(app, 'testuser')
        log_spend(app, ai_client.DEFAULT_DAILY_BUDGET_USD, user_id=payer_id)
        with app.app_context():
            assert ai_client.daily_budget_spent(user=db.session.get(User, payer_id)) is True

    @pytest.mark.parametrize('raw,share', [('0.25', 0.25), ('2', 1.0), ('-1', 0.0), ('half', 1.0)])
    def test_share_is_read_and_clamped_from_the_environment(self, app, monkeypatch, raw, share):
        monkeypatch.setenv('AI_FREE_BUDGET_SHARE', raw)
        assert ai_client.free_budget_share() == share

    @pytest.mark.parametrize('path,body,response_json', ROUTES)
    def test_routes_refuse_an_unpaid_account_once_its_share_is_spent(self, client, app, monkeypatch, auth_token, auth_token2, path, body, response_json):
        monkeypatch.setenv('AI_FREE_BUDGET_SHARE', '0.5')
        make_paying(app, 'testuser')
        log_spend(app, ai_client.DEFAULT_DAILY_BUDGET_USD / 2)
        res, create = post(client, auth_token2, path, body, response_json)
        assert res.status_code == 503
        assert res.get_json()['budget_spent'] is True
        create.assert_not_called()
        res, create = post(client, auth_token, path, body, response_json)
        assert res.status_code == 200
        create.assert_called_once()


class TestPerIpLimit:
    """The per-user limits are free to get around by signing up again, so the
    model routes share one daily counter per IP."""

    def test_model_routes_share_30_calls_a_day_per_ip_across_accounts(self, client, auth_token, auth_token2):
        from limiter import limiter
        limiter.reset()
        limiter.enabled = True
        try:
            gen, insights, review = ROUTES
            # User 1 makes 20 calls, inside all of their own per-user limits
            calls = [(auth_token, gen)] * 10 + [(auth_token, insights)] * 5 + [(auth_token, review)] * 5
            # User 2, from the same IP, makes 10 more
            calls += [(auth_token2, insights)] * 5 + [(auth_token2, review)] * 5
            codes = [post(client, tok, *route)[0].status_code for tok, route in calls]
            assert codes == [200] * 30
            # User 2 hasn't generated anything today, so only the IP's counter can refuse this
            res, create = post(client, auth_token2, *gen)
            assert res.status_code == 429
            create.assert_not_called()
        finally:
            limiter.enabled = False
            limiter.reset()
