import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileStackParamsList } from './types';
import ProfileScreen from '../screens/ProfileTab/ProfileScreen';
import EditProfileScreen from '../screens/ProfileTab/EditProfileScreen';
import EditWorkoutScreen from '../screens/ProfileTab/EditWorkoutScreen';
import ChangePasswordScreen from '../screens/ProfileTab/ChangePasswordScreen';
import SettingsScreen from '../screens/ProfileTab/SettingsScreen';
import AccountSettingsScreen from '../screens/ProfileTab/AccountSettingsScreen';
import ImportScreen from '../screens/ProfileTab/ImportScreen';
import WorkoutSettingsScreen from '../screens/ProfileTab/WorkoutSettingsScreen';
import GpsSettingsScreen from '../screens/ProfileTab/GpsSettingsScreen';
import NotificationSettingsScreen from '../screens/ProfileTab/NotificationSettingsScreen';
import HelpFaqScreen from '../screens/ProfileTab/HelpFaqScreen';
import WorkoutDetails from '../screens/ProfileTab/WorkoutDetails';
import CardioDetailsScreen from '../screens/DashboardTab/CardioDetailsScreen';
import MeasurementsScreen from '../screens/ProfileTab/MeasurementsScreen';
import PersonalRecordsScreen from '../screens/ProfileTab/PersonalRecordsScreen';
import PRDashboardScreen from '../screens/ProfileTab/PRDashboardScreen';
import PRProgressionScreen from '../screens/ProfileTab/PRProgressionScreen';
import GreekRankScreen from '../screens/ProfileTab/GreekRankScreen';
import GreekRankIntroScreen from '../screens/DashboardTab/GreekRankIntroScreen';
import AchievementsScreen from '../screens/ProfileTab/AchievementsScreen';
import AchievementTrackScreen from '../screens/ProfileTab/AchievementTrackScreen';
import BadgeDebugScreen from '../screens/ProfileTab/BadgeDebugScreen';
import { useTheme } from '../context/ThemeContext';

const Stack = createNativeStackNavigator<ProfileStackParamsList>();

export function ProfileStack() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { paddingTop: insets.top, backgroundColor: colors.background } }}>
      <Stack.Screen name="ProfileHome" component={ProfileScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="AccountSettings" component={AccountSettingsScreen} />
      <Stack.Screen name="Import" component={ImportScreen} />
      <Stack.Screen name="WorkoutSettings" component={WorkoutSettingsScreen} />
      <Stack.Screen name="GpsSettings" component={GpsSettingsScreen} />
      <Stack.Screen name="NotificationSettings" component={NotificationSettingsScreen} />
      <Stack.Screen name="HelpFaq" component={HelpFaqScreen} />
      <Stack.Screen name="WorkoutDetails" component={WorkoutDetails} />
      <Stack.Screen name="CardioDetails" component={CardioDetailsScreen} options={{ contentStyle: { paddingTop: 0 } }} />
      <Stack.Screen name="EditWorkout" component={EditWorkoutScreen} />
      <Stack.Screen name="Measurements" component={MeasurementsScreen} />
      <Stack.Screen name="PersonalRecords" component={PersonalRecordsScreen} />
      <Stack.Screen name="PRDashboard" component={PRDashboardScreen} />
      <Stack.Screen name="PRProgression" component={PRProgressionScreen} />
      <Stack.Screen name="GreekRank" component={GreekRankScreen} />
      <Stack.Screen name="GreekRankIntro" component={GreekRankIntroScreen} options={{ contentStyle: { paddingTop: 0 } }} />
      <Stack.Screen name="Achievements" component={AchievementsScreen} />
      <Stack.Screen name="AchievementTrack" component={AchievementTrackScreen} />
      {__DEV__ && <Stack.Screen name="BadgeDebug" component={BadgeDebugScreen} />}
    </Stack.Navigator>
  );
}
