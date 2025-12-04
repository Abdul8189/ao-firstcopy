# Lead Sharing Notification Debug Guide

## Issue
Counselor B is not seeing notifications when Counselor A shares a lead.

## What to Check

### Step 1: Check Server Logs

When Counselor A shares a lead, you should see in server console:
```
Lead share notification saved and verified for counselor X (email@example.com)
```

When Counselor B checks notifications, you should see:
```
Fetching notifications for user X (email@example.com)
```

### Step 2: Verify User IDs

1. **Counselor A's ID**: Check when logged in as Counselor A
2. **Counselor B's ID**: Check when logged in as Counselor B
3. **Verify they are different**: The IDs should match what's in the database

### Step 3: Check Cache Status

The system uses either:
- **Redis** (if connected) - persistent across server restarts
- **In-Memory Cache** (if Redis not connected) - lost on server restart

Check your `.env` file for Redis configuration:
```
REDIS_HOST=localhost
REDIS_PORT=6379
```

### Step 4: Test the Flow

1. **As Counselor A**:
   - Share a lead to Counselor B
   - Check server logs for: `Lead share notification saved`
   - Note the `cacheKey` shown (should be `notifications:<CounselorB_ID>`)

2. **As Counselor B**:
   - Go to `/counselor/notifications`
   - Click Refresh
   - Check server logs for: `Fetching notifications for user`
   - Check the `cacheKey` matches what was saved

### Step 5: Verify Cache Key Match

The cache key must match exactly:
- When saving: `notifications:${targetCounselor.id}`
- When retrieving: `notifications:${req.user.id}`

If these don't match, notifications won't appear.

## Common Issues

1. **Different User IDs**: If Counselor B's logged-in ID doesn't match the target counselor ID used when sharing
2. **Server Restart**: If using in-memory cache, restart clears all notifications
3. **Cache Expiry**: Notifications expire after 1 hour (3600 seconds)
4. **Redis Not Connected**: In-memory cache is per-process and not shared

## Quick Fix Test

Run the test script to verify the flow:
```bash
cd backend
npm run test-lead-sharing
```

This will show you exactly where the issue is.

