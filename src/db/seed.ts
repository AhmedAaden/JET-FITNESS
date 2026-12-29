import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  attendanceLogs,
  clientAssignments,
  gymAds,
  gymClasses,
  gyms,
  membershipPlans,
  planDays,
  planExercises,
  subscriptions,
  users,
  videoAssets,
  workoutLogs,
  workoutPlans,
} from './schema.ts';

function isoDaysFromNow(delta: number): string {
  const d = new Date();
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

export async function seedStarterGymData(actorUser: typeof users.$inferSelect): Promise<{
  seeded: boolean;
  message: string;
}> {
  let gymId = actorUser.gymId;
  if (!gymId) {
    const existingGyms = await db.select().from(gyms).limit(1);
    if (existingGyms.length > 0) {
      gymId = existingGyms[0].id;
    } else {
      const [created] = await db
        .insert(gyms)
        .values({ name: 'JET FITNESS', city: 'London', slug: 'jet-fitness' })
        .returning();
      gymId = created.id;
    }
    await db.update(users).set({ gymId }).where(eq(users.id, actorUser.id));
  }

  // Only seed once per gym so we never duplicate rows
  const existingPlans = await db
    .select({ id: workoutPlans.id })
    .from(workoutPlans)
    .where(eq(workoutPlans.gymId, gymId))
    .limit(1);

  if (existingPlans.length > 0) {
    return { seeded: false, message: 'Starter workspace data is already initialized.' };
  }

  // Create demo client profiles inside the same gym tenant
  const clientSpecs = [
    {
      uid: `demo-client-sarah-${gymId}`,
      email: 'sarah.chen@apexgym.example',
      fullName: 'Sarah Chen',
      phone: '+44 20 7946 0192',
      avatarUrl: '/src/assets/images/client_avatar_sarah_1798273400961.jpg',
      trainingGoal: 'Lower-body strength and squat depth consistency',
    },
    {
      uid: `demo-client-omar-${gymId}`,
      email: 'omar.farouk@apexgym.example',
      fullName: 'Omar Farouk',
      phone: '+44 20 7946 0411',
      avatarUrl: '',
      trainingGoal: 'Hypertrophy and shoulder mobility rebuild',
    },
    {
      uid: `demo-client-elena-${gymId}`,
      email: 'elena.popov@apexgym.example',
      fullName: 'Elena Popov',
      phone: '+44 20 7946 0823',
      avatarUrl: '',
      trainingGoal: 'Posterior chain power and 5K endurance',
    },
  ];

  const clientRows: Array<typeof users.$inferSelect> = [];
  for (const spec of clientSpecs) {
    const [row] = await db
      .insert(users)
      .values({
        uid: spec.uid,
        email: spec.email,
        fullName: spec.fullName,
        role: 'client',
        gymId,
        phone: spec.phone,
        avatarUrl: spec.avatarUrl,
        trainingGoal: spec.trainingGoal,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { fullName: spec.fullName, trainingGoal: spec.trainingGoal },
      })
      .returning();
    clientRows.push(row);
  }

  // Membership plans matching the GymSaaS guide
  const tierValues = [
    {
      gymId,
      name: 'Basic',
      targetAudience: 'For independent gym members',
      priceCents: 4900,
      durationDays: 30,
      classesPerMonth: 8,
      ptSessionsPerMonth: 0,
      videoLibraryAccess: true,
      isActive: true,
    },
    {
      gymId,
      name: 'Pro Coaching',
      targetAudience: 'For guided 1-on-1 strength programs',
      priceCents: 14900,
      durationDays: 30,
      classesPerMonth: 20,
      ptSessionsPerMonth: 2,
      videoLibraryAccess: true,
      isActive: true,
    },
    {
      gymId,
      name: 'Elite Performance',
      targetAudience: 'For dedicated athletes and form audits',
      priceCents: 24900,
      durationDays: 30,
      classesPerMonth: 99,
      ptSessionsPerMonth: 6,
      videoLibraryAccess: true,
      isActive: true,
    },
  ];

  const insertedTiers = await db.insert(membershipPlans).values(tierValues).returning();

  await db.insert(subscriptions).values([
    {
      gymId,
      memberId: clientRows[0].id,
      planId: insertedTiers[1].id,
      startDate: isoDaysFromNow(-18),
      endDate: isoDaysFromNow(12),
      status: 'active',
      autoRenew: true,
    },
    {
      gymId,
      memberId: clientRows[1].id,
      planId: insertedTiers[2].id,
      startDate: isoDaysFromNow(-27),
      endDate: isoDaysFromNow(3),
      status: 'expiring',
      autoRenew: false,
    },
    {
      gymId,
      memberId: clientRows[2].id,
      planId: insertedTiers[0].id,
      startDate: isoDaysFromNow(-10),
      endDate: isoDaysFromNow(20),
      status: 'active',
      autoRenew: true,
    },
  ]);

  // Starter form-guide entries with generated gym photography (coaches upload real MP4/WebM clips directly)
  const insertedVideos = await db
    .insert(videoAssets)
    .values([
      {
        gymId,
        coachId: actorUser.id,
        title: 'Barbell Back Squat — Parallel Depth',
        description:
          'Demonstrates tripod foot pressure, controlled 3-second descent, and neutral torso bracing inside the power rack.',
        muscleGroup: 'Legs',
        equipment: 'Barbell',
        difficulty: 'Intermediate',
        durationSec: 42,
        posterUrl: '/src/assets/images/thumb_barbell_squat_1798273398940.jpg',
        cues: [
          'Set bar firmly across upper traps with wrists stacked straight',
          'Take a deep nasal brace into your belt before unlocking hips and knees',
          'Track knees in line with second and third toes to parallel depth',
          'Drive evenly through mid-foot and keep chest angle steady on ascent',
        ],
        markers: [
          { timeSec: 4, label: 'Unrack & Stance', note: 'Heels shoulder-width, toes turned slightly out.' },
          { timeSec: 18, label: 'Bottom Position', note: 'Hip crease drops cleanly below knee level.' },
          { timeSec: 31, label: 'Drive & Lockout', note: 'Accelerate hips vertically without lumbar drift.' },
        ],
      },
      {
        gymId,
        coachId: actorUser.id,
        title: 'Romanian Deadlift — Hip Hinge',
        description:
          'Focuses on maximizing hamstring tension while keeping the barbell shaved close along the thighs and shins.',
        muscleGroup: 'Posterior Chain',
        equipment: 'Barbell',
        difficulty: 'Intermediate',
        durationSec: 38,
        posterUrl: '/src/assets/images/thumb_romanian_deadlift_1798273401677.jpg',
        cues: [
          'Keep soft unlock in the knees fixed throughout the entire hinge',
          'Push hips straight backward as if closing a car door',
          'Pack lats down so the bar never drifts away from your legs',
          'Stop just below the kneecap once hip travel stops to spare lower back',
        ],
        markers: [
          { timeSec: 5, label: 'Top Brace', note: 'Shoulders stacked over mid-foot, lats engaged.' },
          { timeSec: 19, label: 'Full Stretch', note: 'Flat neutral spine, vertical shins.' },
          { timeSec: 30, label: 'Hip Extension', note: 'Squeeze glutes cleanly to neutral standing.' },
        ],
      },
      {
        gymId,
        coachId: actorUser.id,
        title: 'Standing Dumbbell Overhead Press',
        description:
          'Builds vertical pressing strength with ribcage control and a clean biceps-by-ears lockout.',
        muscleGroup: 'Shoulders',
        equipment: 'Dumbbells',
        difficulty: 'Beginner',
        durationSec: 34,
        posterUrl: '/src/assets/images/thumb_overhead_press_1798273400697.jpg',
        cues: [
          'Squeeze glutes and quads to prevent lower-back hyperextension',
          'Start dumbbells slightly in front of the shoulders at a 30° elbow angle',
          'Press straight up and finish with arms stacked cleanly over mid-foot',
        ],
        markers: [
          { timeSec: 6, label: 'Rack Position', note: 'Wrists neutral, forearms strictly vertical.' },
          { timeSec: 21, label: 'Overhead Lockout', note: 'Ribs down, chin tucked neutral.' },
        ],
      },
      {
        gymId,
        coachId: actorUser.id,
        title: 'Seated Cable Row — Neutral Posture',
        description:
          'Scapular retraction drill emphasizing mid-back engagement without momentum rocking from the hips.',
        muscleGroup: 'Back',
        equipment: 'Cable Machine',
        difficulty: 'Beginner',
        durationSec: 36,
        posterUrl: '/src/assets/images/thumb_cable_row_1798273400597.jpg',
        cues: [
          'Keep torso upright and tall from the crown of the head',
          'Initiate the pull by drawing shoulder blades back and down',
          'Pause for a full second when handles touch lower ribs',
        ],
        markers: [
          { timeSec: 8, label: 'Full Reach', note: 'Protract shoulders without rounding lumbar spine.' },
          { timeSec: 22, label: 'Peak Contraction', note: 'Elbows brush ribs, chest remains proud.' },
        ],
      },
    ])
    .returning();

  // Starter Workout Plan 1
  const [strengthPlan] = await db
    .insert(workoutPlans)
    .values({
      gymId,
      coachId: actorUser.id,
      title: 'Foundational Lower & Upper Strength',
      goal: 'Strength',
      difficulty: 'Intermediate',
      durationWeeks: 6,
      status: 'published',
      description:
        'A structured 2-day alternating strength progression built around compound barbell patterns with slow eccentric control and video form references.',
    })
    .returning();

  const [dayA, dayB] = await db
    .insert(planDays)
    .values([
      {
        planId: strengthPlan.id,
        dayOrder: 1,
        label: 'Day 1 — Lower Body Foundation',
        focusArea: 'Quads & Posterior Chain',
      },
      {
        planId: strengthPlan.id,
        dayOrder: 2,
        label: 'Day 2 — Upper Push & Pull',
        focusArea: 'Shoulders & Mid-Back',
      },
    ])
    .returning();

  const insertedExercisesA = await db
    .insert(planExercises)
    .values([
      {
        dayId: dayA.id,
        videoId: insertedVideos[0].id,
        exerciseName: 'Barbell Back Squat',
        sets: 4,
        reps: '6-8',
        tempo: '3-1-1-0',
        restSec: 120,
        targetLoad: 'RPE 7.5',
        coachNotes: 'Pause cleanly for one count at parallel before driving up. Attach your form clip note if heels lift.',
        sortOrder: 1,
      },
      {
        dayId: dayA.id,
        videoId: insertedVideos[1].id,
        exerciseName: 'Romanian Deadlift',
        sets: 3,
        reps: '8-10',
        tempo: '3-1-2-0',
        restSec: 90,
        targetLoad: 'RPE 8',
        coachNotes: 'Focus on hamstring tension on the way down and avoid bending deeper once hips stop traveling back.',
        sortOrder: 2,
      },
    ])
    .returning();

  await db.insert(planExercises).values([
    {
      dayId: dayB.id,
      videoId: insertedVideos[2].id,
      exerciseName: 'Standing Dumbbell Overhead Press',
      sets: 3,
      reps: '10',
      tempo: '2-1-1-0',
      restSec: 90,
      targetLoad: 'RPE 7.5',
      coachNotes: 'Keep glutes squeezed tight so the ribcage does not flare at lockout.',
      sortOrder: 1,
    },
    {
      dayId: dayB.id,
      videoId: insertedVideos[3].id,
      exerciseName: 'Seated Cable Row',
      sets: 4,
      reps: '10-12',
      tempo: '2-1-2-1',
      restSec: 75,
      targetLoad: 'RPE 8',
      coachNotes: 'Hold peak contraction at lower ribs for a crisp one-second squeeze.',
      sortOrder: 2,
    },
  ]);

  // Starter Workout Plan 2 (Draft)
  const [mobilityPlan] = await db
    .insert(workoutPlans)
    .values({
      gymId,
      coachId: actorUser.id,
      title: 'Posture & Joint Stability Block',
      goal: 'Mobility',
      difficulty: 'Beginner',
      durationWeeks: 4,
      status: 'draft',
      description:
        'Low-fatigue shoulder stability and posterior chain activation routine ideal for desk-bound members ramping up to barbell training.',
    })
    .returning();

  const [mobDay] = await db
    .insert(planDays)
    .values([
      {
        planId: mobilityPlan.id,
        dayOrder: 1,
        label: 'Day 1 — Posture Reset',
        focusArea: 'Upper Back & Scapulae',
      },
    ])
    .returning();

  await db.insert(planExercises).values([
    {
      dayId: mobDay.id,
      videoId: insertedVideos[3].id,
      exerciseName: 'Seated Cable Row',
      sets: 3,
      reps: '12-15',
      tempo: '2-2-2-1',
      restSec: 60,
      targetLoad: 'Light / RPE 6',
      coachNotes: 'Prioritize full scapular glide over heavy stack weight.',
      sortOrder: 1,
    },
  ]);

  // Assign published plan to Sarah and Omar
  const insertedAssignments = await db
    .insert(clientAssignments)
    .values([
      {
        gymId,
        planId: strengthPlan.id,
        clientId: clientRows[0].id,
        coachId: actorUser.id,
        startDate: isoDaysFromNow(-10),
        status: 'active',
        welcomeNote: 'Focus on controlled eccentric tempo during weeks 1 and 2 before adding load.',
      },
      {
        gymId,
        planId: strengthPlan.id,
        clientId: clientRows[1].id,
        coachId: actorUser.id,
        startDate: isoDaysFromNow(-4),
        status: 'active',
        welcomeNote: 'Review the overhead press ribcage cue before your first upper session.',
      },
    ])
    .returning();

  // Sample completed workout logs for Sarah
  await db.insert(workoutLogs).values([
    {
      assignmentId: insertedAssignments[0].id,
      exerciseId: insertedExercisesA[0].id,
      clientId: clientRows[0].id,
      setNumber: 1,
      completedReps: '8',
      weightKg: '60',
      clientNote: 'Depth felt solid after warm-up pauses.',
    },
    {
      assignmentId: insertedAssignments[0].id,
      exerciseId: insertedExercisesA[0].id,
      clientId: clientRows[0].id,
      setNumber: 2,
      completedReps: '7',
      weightKg: '62.5',
      clientNote: '',
    },
  ]);

  // Starter group classes
  await db.insert(gymClasses).values([
    {
      gymId,
      coachId: actorUser.id,
      title: 'Barbell Technique Lab',
      category: 'Strength',
      room: 'Lifting Platform',
      dayLabel: 'Monday',
      timeLabel: '07:30',
      durationMin: 60,
      capacity: 12,
    },
    {
      gymId,
      coachId: actorUser.id,
      title: 'Posterior Chain & Mobility',
      category: 'Mobility',
      room: 'Studio B',
      dayLabel: 'Wednesday',
      timeLabel: '18:00',
      durationMin: 45,
      capacity: 16,
    },
    {
      gymId,
      coachId: actorUser.id,
      title: 'Upper Body Conditioning',
      category: 'Hypertrophy',
      room: 'Main Floor',
      dayLabel: 'Friday',
      timeLabel: '12:15',
      durationMin: 50,
      capacity: 18,
    },
  ]);

  await db.insert(attendanceLogs).values([
    {
      gymId,
      memberId: clientRows[0].id,
      checkInToken: `APEX-${clientRows[0].id}-9412`,
    },
    {
      gymId,
      memberId: clientRows[2].id,
      checkInToken: `APEX-${clientRows[2].id}-3188`,
    },
  ]);

  const existingAds = await db
    .select({ id: gymAds.id })
    .from(gymAds)
    .where(eq(gymAds.gymId, gymId))
    .limit(1);

  if (existingAds.length === 0) {
    await db.insert(gymAds).values([
      {
        gymId,
        createdById: actorUser.id,
        title: 'Save 25% on Recovery & Mobility Kits',
        advertiser: 'JET FITNESS Recovery',
        category: 'Gear Offer',
        placement: 'hero',
        summary:
          'Exclusive member discount on foam rollers, lacrosse balls, and compression bands to improve squat depth and joint prep.',
        imageUrl: '/src/assets/images/ad_banner_recovery_gear_1798275361519.jpg',
        promoCode: 'RECOVER25',
        ctaLabel: 'Claim Gear Offer',
        ctaUrl: '',
        validUntil: isoDaysFromNow(45),
        status: 'active',
        clicksCount: 0,
      },
      {
        gymId,
        createdById: actorUser.id,
        title: 'Clean Protein & Electrolyte Refuel Packs',
        advertiser: 'Northwind Nutrition',
        category: 'Supplement Partner',
        placement: 'website_grid',
        summary:
          'Pick up a 12-pack of low-sugar recovery bars and hydration sachets at the front desk with your active membership code.',
        imageUrl: '/src/assets/images/ad_banner_nutrition_bar_1798275363496.jpg',
        promoCode: 'FUEL15',
        ctaLabel: 'View Nutrition Deal',
        ctaUrl: '',
        validUntil: isoDaysFromNow(60),
        status: 'active',
        clicksCount: 0,
      },
      {
        gymId,
        createdById: actorUser.id,
        title: 'Book a 1-on-1 Form Audit Session',
        advertiser: 'JET FITNESS Coaching',
        category: 'PT Promo',
        placement: 'client_player',
        summary:
          'Bring your squat, hinge, or press videos for a 30-minute video breakdown and tailored mobility prescription with a head coach.',
        imageUrl: '/src/assets/images/thumb_overhead_press_1798273400697.jpg',
        promoCode: 'AUDIT20',
        ctaLabel: 'Reserve Audit Slot',
        ctaUrl: '',
        validUntil: isoDaysFromNow(30),
        status: 'active',
        clicksCount: 0,
      },
    ]);
  }

  return { seeded: true, message: 'Starter coaching workspace initialized.' };
}
