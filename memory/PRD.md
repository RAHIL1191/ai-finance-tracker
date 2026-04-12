# FinSight - PRD

## Overview
**App**: FinSight  
**Type**: Personal Finance Mobile App (React Native Expo)  
**Date Started**: 2026-04-12  
**Status**: MVP Complete ✅

## Problem Statement
Build a production-grade personal finance mobile app called FinSight with React Native Expo. The app should look professional grade with elegant look and functionality.

## Architecture
- **Frontend**: React Native Expo SDK 54, expo-router (file-based routing), react-native-gifted-charts
- **Backend**: FastAPI (Python), MongoDB (finsight_db), Motor (async)
- **AI**: Emergent Universal Key → gpt-5.2 (OpenAI), configurable via AI_MODEL env
- **Auth**: Emergent Google OAuth (https://auth.emergentagent.com)

## User Personas
- Canadian professionals (ages 25-45) managing personal finances
- Tech-savvy users wanting a premium financial dashboard experience
- Users with RRSP/TFSA accounts, mortgages, and investment portfolios

## Core Requirements (Static)
1. Google OAuth authentication
2. Dashboard with net worth, cash flow, spending charts, AI insights
3. Transaction management with AI auto-categorization
4. Bills tracking with due date alerts
5. Analytics with spending breakdown and trend charts
6. AI chat assistant with financial context
7. Net worth tracking (RRSP/TFSA/HELOC Canadian fields)
8. Portfolio holdings tracking
9. Budget management with progress tracking
10. Savings goals with AI projected completion dates
11. CAD currency, en-CA locale throughout

## What's Been Implemented (2026-04-12)

### Backend (FastAPI + MongoDB)
- ✅ Auth: `/api/auth/session`, `/api/auth/me`, `/api/auth/logout`
- ✅ Transactions: CRUD, approve/reject pending, AI categorization
- ✅ Bills: CRUD with status management
- ✅ Net Worth: Snapshots with assets/liabilities tracking
- ✅ Analytics: MongoDB aggregations for spending, monthly summary, trends
- ✅ AI Chat: Context-aware chat with transaction history
- ✅ AI Insights: 3 personalized insights per user
- ✅ Budgets: CRUD with spend tracking
- ✅ Goals: CRUD with AI-projected completion dates
- ✅ Portfolio: Holdings with market value, gain/loss calculations
- ✅ User preferences: Theme, AI model, notifications
- ✅ Seed data: Demo data for new users (15 transactions, 4 bills, 2 NW snapshots, 4 budgets, 2 goals, 4 holdings)

### Frontend (React Native Expo)
- ✅ Auth: Login screen (Google), auth callback handler
- ✅ Root layout with ThemeProvider + AuthProvider
- ✅ Dark/Light/System theme support with persistence
- ✅ Bottom tab navigation (Dashboard, Transactions, Bills, Analytics, AI)
- ✅ Dashboard: Net worth card, cash flow widgets, spending donut chart, AI insights, recent transactions, upcoming bills
- ✅ Transactions: Paginated list, filters, search, add modal, approve/reject pending
- ✅ Bills: Status summary cards, bill list with overdue/upcoming/paid filters
- ✅ Analytics: Spending breakdown pie, income vs expense bar chart, category trends
- ✅ AI Assistant: Chat interface with history, quick prompts, typing indicator
- ✅ Net Worth: Trend chart, snapshot form (RRSP/TFSA/HELOC/mortgage), history
- ✅ Portfolio: Holdings table, asset allocation pie, gain/loss display
- ✅ Budgets: Progress bar cards, savings goals with AI projections
- ✅ Settings: Profile, appearance (theme), notifications, AI model config

## Prioritized Backlog

### P0 (Critical - next sprint)
- [ ] Add push notifications for bill reminders
- [ ] CSV transaction import (papaparse)
- [ ] Transaction editing (PATCH with full form)

### P1 (Important)
- [ ] Gmail OAuth integration (email receipt parsing)
- [ ] Plaid bank sync integration
- [ ] SnapTrade portfolio sync
- [ ] Monthly email report generation

### P2 (Nice to have)
- [ ] Duplicate transaction detection
- [ ] Receipt photo capture
- [ ] Tax document tracking
- [ ] Multi-account support

## Next Tasks
1. Test Google OAuth login flow end-to-end
2. Add transaction editing capability
3. Implement CSV import for transactions
4. Add bill reminder notifications
5. Consider adding swipe gestures for transaction approve/reject
