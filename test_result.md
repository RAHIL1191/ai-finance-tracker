#====================================================================================================
# START - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================

# THIS SECTION CONTAINS CRITICAL TESTING INSTRUCTIONS FOR BOTH AGENTS
# BOTH MAIN_AGENT AND TESTING_AGENT MUST PRESERVE THIS ENTIRE BLOCK

# Communication Protocol:
# If the `testing_agent` is available, main agent should delegate all testing tasks to it.
#
# You have access to a file called `test_result.md`. This file contains the complete testing state
# and history, and is the primary means of communication between main and the testing agent.
#
# Main and testing agents must follow this exact format to maintain testing data. 
# The testing data must be entered in yaml format Below is the data structure:
# 
## user_problem_statement: {problem_statement}
## backend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.py"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## frontend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.js"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## metadata:
##   created_by: "main_agent"
##   version: "1.0"
##   test_sequence: 0
##   run_ui: false
##
## test_plan:
##   current_focus:
##     - "Task name 1"
##     - "Task name 2"
##   stuck_tasks:
##     - "Task name with persistent issues"
##   test_all: false
##   test_priority: "high_first"  # or "sequential" or "stuck_first"
##
## agent_communication:
##     -agent: "main"  # or "testing" or "user"
##     -message: "Communication message between agents"

# Protocol Guidelines for Main agent
#
# 1. Update Test Result File Before Testing:
#    - Main agent must always update the `test_result.md` file before calling the testing agent
#    - Add implementation details to the status_history
#    - Set `needs_retesting` to true for tasks that need testing
#    - Update the `test_plan` section to guide testing priorities
#    - Add a message to `agent_communication` explaining what you've done
#
# 2. Incorporate User Feedback:
#    - When a user provides feedback that something is or isn't working, add this information to the relevant task's status_history
#    - Update the working status based on user feedback
#    - If a user reports an issue with a task that was marked as working, increment the stuck_count
#    - Whenever user reports issue in the app, if we have testing agent and task_result.md file so find the appropriate task for that and append in status_history of that task to contain the user concern and problem as well 
#
# 3. Track Stuck Tasks:
#    - Monitor which tasks have high stuck_count values or where you are fixing same issue again and again, analyze that when you read task_result.md
#    - For persistent issues, use websearch tool to find solutions
#    - Pay special attention to tasks in the stuck_tasks list
#    - When you fix an issue with a stuck task, don't reset the stuck_count until the testing agent confirms it's working
#
# 4. Provide Context to Testing Agent:
#    - When calling the testing agent, provide clear instructions about:
#      - Which tasks need testing (reference the test_plan)
#      - Any authentication details or configuration needed
#      - Specific test scenarios to focus on
#      - Any known issues or edge cases to verify
#
# 5. Call the testing agent with specific instructions referring to test_result.md
#
# IMPORTANT: Main agent must ALWAYS update test_result.md BEFORE calling the testing agent, as it relies on this file to understand what to test next.

#====================================================================================================
# END - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================



#====================================================================================================
# Testing Data - Main Agent and testing sub agent both should log testing data below this section
#====================================================================================================

user_problem_statement: |
  FinSight personal finance app (React Native + Expo, FastAPI, MongoDB).
  Issues fixed:
  1. Google OAuth login broken on Expo Go (native) - fixed by using WebBrowser.openAuthSessionAsync 
     and AsyncStorage for session token persistence.
  2. Bill due-date push notifications + in-app alerts - wired up useNotifications hook in bills.tsx.
  3. Weekly email digest via Resend - backend endpoint /api/email/digest added, Settings has 
     "Send Digest Now" button, weekly background scheduler runs on startup.

backend:
  - task: "Core API endpoints (transactions, bills, analytics, networth, portfolio, budgets)"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: true
        agent: "testing"
        comment: "17/17 backend tests passed in previous session"

  - task: "Google OAuth session endpoint /api/auth/session"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
      - working: true
        agent: "testing"
        comment: "Auth session exchange works via Emergent backend"
      - working: "NA"
        agent: "main"
        comment: "Backend unchanged. Frontend now stores session_token from response in AsyncStorage and sends it as Bearer token in Authorization header."

  - task: "Weekly email digest endpoint /api/email/digest"
    implemented: true
    working: "NA"
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Added POST /api/email/digest endpoint. Uses resend.Emails.send() via asyncio.to_thread(). RESEND_API_KEY is set in .env. Weekly background scheduler also added to startup event."

frontend:
  - task: "Google OAuth login fix for Expo Go (native)"
    implemented: true
    working: "NA"
    file: "frontend/app/login.tsx"
    stuck_count: 1
    priority: "high"
    needs_retesting: true
    status_history:
      - working: false
        agent: "user"
        comment: "User reported login not working on Expo Go app"
      - working: "NA"
        agent: "main"
        comment: "Fixed: On Platform.OS !== 'web', now uses WebBrowser.openAuthSessionAsync(authUrl, redirectUrl) to open auth in in-app browser. Parses session_id from result.url hash fragment. Calls login(sessionId) from AuthContext which stores token in AsyncStorage."

  - task: "AsyncStorage-based session token persistence"
    implemented: true
    working: "NA"
    file: "frontend/utils/api.ts, frontend/context/AuthContext.tsx"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "api.ts now has setSessionToken/getSessionToken using AsyncStorage. Each request includes Authorization: Bearer <token>. AuthContext.login stores token from response. AuthContext.logout clears token. AuthContext.checkAuth validates stored token."

  - task: "Bill due-date in-app notifications"
    implemented: true
    working: "NA"
    file: "frontend/app/(tabs)/bills.tsx"
    stuck_count: 0
    priority: "medium"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Integrated useNotifications hook in bills.tsx. Requests permissions on mount. After bills fetch, calls scheduleBillNotification for upcoming/overdue bills. NotificationBanner renders in-app alerts for bills due within 3 days."

  - task: "Settings - Send Weekly Digest button"
    implemented: true
    working: "NA"
    file: "frontend/app/settings.tsx"
    stuck_count: 0
    priority: "medium"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Added Send Weekly Digest Now button in notifications tab. Calls POST /api/email/digest. Shows Alert with success/error message."

metadata:
  created_by: "main_agent"
  version: "1.0"
  test_sequence: 1
  run_ui: false

test_plan:
  current_focus:
    - "Google OAuth session endpoint /api/auth/session"
    - "Weekly email digest endpoint /api/email/digest"
  stuck_tasks: []
  test_all: false
  test_priority: "high_first"

agent_communication:
  - agent: "main"
    message: |
      Fixed 3 things:
      1. Google login on native Expo Go: Used WebBrowser.openAuthSessionAsync instead of window.location.href
      2. AsyncStorage token: api.ts now stores and sends Bearer token so auth persists on mobile
      3. Weekly email digest: POST /api/email/digest endpoint + Settings button + Monday scheduler
      
      Please test:
      - Backend: /api/email/digest endpoint (requires auth session first)
      - Backend: /api/auth/session still works
      - Frontend can be tested separately by user on device
