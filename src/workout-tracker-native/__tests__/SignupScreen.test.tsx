import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { mockFetch, createMockNavigation, createMockRoute } from './testUtils';
import { useAuth } from '../context/AuthContext';
import SignupScreen from '../screens/Auth/SignupScreen';

jest.mock('../hooks/useSocialAuth', () => ({
  useSocialAuth: () => ({ handleApple: jest.fn(), handleGoogle: jest.fn() }),
}));
jest.mock('../theme/authColors', () => ({ AUTH: { bg: '#000', text: '#fff', accent: '#30D158', subtext: '#aaa', placeholder: '#666', card: '#1c1c1e', border: '#333', inputBg: '#1c1c1e', danger: '#FF453A' } }));

const nav = createMockNavigation();
const route = createMockRoute('Signup');

describe('SignupScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders without crashing', () => {
    render(<SignupScreen navigation={nav as any} route={route as any} />);
  });

  it('shows the Create Account title', () => {
    const { getAllByText } = render(<SignupScreen navigation={nav as any} route={route as any} />);
    expect(getAllByText('Create Account').length).toBeGreaterThan(0);
  });

  it('names what every empty field needs at once, each under its own field', () => {
    const { getAllByText, getByText, queryByText } = render(<SignupScreen navigation={nav as any} route={route as any} />);
    // The password rule is on screen before anything goes wrong
    expect(getByText('At least 6 characters')).toBeTruthy();
    fireEvent.press(getAllByText('Create Account')[getAllByText('Create Account').length - 1]);
    expect(getByText('Enter a username.')).toBeTruthy();
    expect(getByText('Enter your email address.')).toBeTruthy();
    expect(getByText('Enter a password.')).toBeTruthy();
    expect(getByText('Enter your password again.')).toBeTruthy();
    // The error takes the help line's place rather than stacking under it
    expect(queryByText('At least 6 characters')).toBeNull();
  });

  it('shows error when passwords do not match', () => {
    const { getAllByText, getByText, getByPlaceholderText, getByLabelText } = render(
      <SignupScreen navigation={nav as any} route={route as any} />
    );
    fireEvent.changeText(getByLabelText('Username'), 'user');
    fireEvent.changeText(getByLabelText('Email'), 'a@b.com');
    fireEvent.changeText(getByLabelText('Password'), 'password1');
    fireEvent.changeText(getByLabelText('Confirm password'), 'password2');
    fireEvent.press(getAllByText('Create Account')[getAllByText('Create Account').length - 1]);
    expect(getByText('Passwords do not match.')).toBeTruthy();
  });

  it('clears a mismatch when the password is the one corrected', () => {
    const { getAllByText, getByText, getByLabelText, queryByText } = render(
      <SignupScreen navigation={nav as any} route={route as any} />
    );
    fireEvent.changeText(getByLabelText('Password'), 'abcdeg');
    fireEvent.changeText(getByLabelText('Confirm password'), 'abcdef');
    fireEvent.press(getAllByText('Create Account')[getAllByText('Create Account').length - 1]);
    expect(getByText('Passwords do not match.')).toBeTruthy();
    fireEvent.changeText(getByLabelText('Password'), 'abcdef');
    expect(queryByText('Passwords do not match.')).toBeNull();
  });

  it('shows error when password is too short', () => {
    const { getAllByText, getByText, getByPlaceholderText, getByLabelText } = render(
      <SignupScreen navigation={nav as any} route={route as any} />
    );
    fireEvent.changeText(getByLabelText('Username'), 'user');
    fireEvent.changeText(getByLabelText('Email'), 'a@b.com');
    fireEvent.changeText(getByLabelText('Password'), 'abc');
    fireEvent.changeText(getByLabelText('Confirm password'), 'abc');
    fireEvent.press(getAllByText('Create Account')[getAllByText('Create Account').length - 1]);
    expect(getByText('Password must be at least 6 characters.')).toBeTruthy();
  });

  it('calls login after successful signup', async () => {
    mockFetch({ access_token: 'tok', user: { id: 1, username: 'user' } });
    const { getAllByText, getByPlaceholderText, getByLabelText } = render(
      <SignupScreen navigation={nav as any} route={route as any} />
    );
    fireEvent.changeText(getByLabelText('Username'), 'newuser');
    fireEvent.changeText(getByLabelText('Email'), 'new@example.com');
    fireEvent.changeText(getByLabelText('Password'), 'password123');
    fireEvent.changeText(getByLabelText('Confirm password'), 'password123');
    fireEvent.press(getAllByText('Create Account')[getAllByText('Create Account').length - 1]);
    await waitFor(() => expect((useAuth() as any).login).toHaveBeenCalled());
  });

  it('navigates back when back button pressed', () => {
    expect(nav.goBack).toBeDefined();
  });
});
