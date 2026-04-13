# Auth Testing Playbook for FinSight

## Test User Creation
```bash
mongosh --eval "
use('finsight_db');
var userId = 'test-user-' + Date.now();
var sessionToken = 'test_session_' + Date.now();
db.users.insertOne({
  user_id: userId,
  email: 'test.user.' + Date.now() + '@example.com',
  name: 'Test User',
  picture: 'https://via.placeholder.com/150',
  currency: 'CAD',
  locale: 'en-CA',
  theme: 'system',
  ai_model: 'gpt-5.2',
  notifications: {email: true, bill_reminders: true, weekly_report: false, anomaly_alerts: true},
  created_at: new Date()
});
db.user_sessions.insertOne({
  user_id: userId,
  session_token: sessionToken,
  expires_at: new Date(Date.now() + 7*24*60*60*1000),
  created_at: new Date()
});
print('Session token: ' + sessionToken);
print('User ID: ' + userId);
"
```

## Backend API Test
```bash
# Test auth endpoint
curl -X GET "https://cashflow-preview-5.preview.emergentagent.com/api/auth/me" \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN"

# Test transactions
curl -X GET "https://cashflow-preview-5.preview.emergentagent.com/api/transactions?limit=5" \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN"

# Seed data
curl -X POST "https://cashflow-preview-5.preview.emergentagent.com/api/seed" \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN"
```

## Browser Cookie Test
```python
await page.context.add_cookies([{
    "name": "session_token",
    "value": "YOUR_SESSION_TOKEN",
    "domain": "cashflow-preview-5.preview.emergentagent.com",
    "path": "/",
    "httpOnly": True,
    "secure": True,
    "sameSite": "None"
}])
await page.goto("https://cashflow-preview-5.preview.emergentagent.com")
```

## Checklist
- [ ] User document has user_id field
- [ ] Session user_id matches user's user_id
- [ ] /api/auth/me returns user data
- [ ] Dashboard loads without redirect
- [ ] CRUD operations work for transactions/bills/budgets/goals
