# Detailed Design – Function List

Each function = Class Diagram + Sequence Diagram + Class Specification.
Derived from backend/src/routes (378 endpoints grouped into 182 use-case level functions).

## 3.1 Authentication
1. Sign Up
2. Verify Email
3. Sign In
4. Sign In with Google
5. Forgot & Reset Password
6. Refresh Access Token
7. Sign Out
8. Manage Login Sessions

## 3.2 Account & Profile
1. View Profile
2. Update Profile
3. Update Camera Consent
4. Close Account

## 3.3 CV Analysis
1. Upload & Analyze CV
2. View CV Analysis History
3. View CV Analysis Detail
4. Delete CV Analysis
5. Rate CV Analysis
6. Match CV with JD

## 3.4 AI Mock Interview
1. Start Interview Session
2. Answer Interview Question
3. Complete Interview
4. Evaluate Interview
5. View Interview History
6. View Interview Detail
7. Generate Follow-up Questions
8. Analyze Face Frame
9. Pre-generate Avatar Video

## 3.5 Mentor Discovery
1. Search Mentors
2. View Mentor Profile
3. View Mentor Availability
4. View Mentor Reviews

## 3.6 Booking (Customer)
1. Schedule Learning Path Session
2. Pay Learning Path by Bank Transfer
3. View My Learning Path Sessions
4. Join Meeting Room
5. Report Mentor No-Show
6. Download Learning Path Invoice

## 3.7 Booking (Mentor)
1. View Mentor Learning Path Sessions
2. Propose Supplementary Session
3. Start & Check-in Meeting
4. Submit Session Feedback
5. Save Mentor Knowledge
6. Reschedule Session by Mentor

## 3.8 Mentorship Request
1. Submit Mentorship Request
2. View Mentorship Requests
3. Send Offer
4. Accept & Schedule Assessment Session
5. Close Mentorship Request
6. Build Learning Path
7. Review Learning Path
8. Revise Learning Path
9. View Learning Path Progress
10. Withdraw Offer
11. Select Offer

## 3.9 Subscription & Payment
1. View Plan Catalog
2. Upgrade Plan by Bank Transfer
3. Cancel Plan
4. Confirm Payment via SePay Webhook
5. View Payment History
6. Check Transfer Status

## 3.10 Course Learning
1. Browse Courses
2. View Course Detail
3. Enroll Free Course
4. View My Courses
5. Learn Lesson & Update Progress
6. Get Certificate
7. Buy Course by Bank Transfer

## 3.11 Cart & Checkout
1. Add Course to Cart
2. Remove Course from Cart
3. Validate Coupon
4. Checkout Cart
5. Cancel Order

## 3.12 Review & Report
1. Write Review
2. Reply to Review
3. Delete Review
4. Submit Report

## 3.13 Notification
1. View Notifications
2. Mark Notification as Read
3. Mark All as Read
4. Delete Notification

## 3.14 Mentor Profile
1. Apply as Mentor
2. Update Mentor Profile
3. Manage Availability
4. Request Price Change

## 3.15 Course Management (Mentor)
1. Create Course
2. Update Course
3. Submit Course for Review
4. Delete Course
5. Upload Course Video
6. View & Answer Course Q&A
7. Preview Course Pre-screening

## 3.16 Mentor Finance
1. View Mentor Dashboard
2. View Earnings
3. Update Payout Account
4. Request Payout

## 3.17 Moderation
1. Approve / Reject Course
2. Archive Course
3. Create / Import Questions
4. Update Question
5. Approve / Deprecate Question
6. Claim Moderation Item
7. Resolve Moderation Item

## 3.18 Admin – Users & Mentors
1. View Users
2. Lock / Unlock User
3. Change User Role
4. Close User Account
5. Approve / Reject Mentor
6. Set Mentor Course Commission
7. Approve / Reject Price Change

## 3.19 Admin – Finance
1. Confirm Bank Transfer
2. Confirm Learning Path Refund
3. Refund Held Payment
4. Approve / Reject Payout
5. Mark Payout as Paid
6. Release Mentor Earnings
7. Confirm Learning Path Payment
8. Reconcile Finance
9. Clear Mentor Earnings

## 3.20 Admin – Monitoring
1. Resolve Report
2. Toggle Review Visibility
3. View System Statistics
4. View AI Cost Dashboard
5. View User Behavior Analytics
6. View Audit Log
7. View Revenue Analytics

## 3.22 Candidate Profile
1. View Candidate Profile
2. Update Self-Declared Data
3. Aggregate Competency Profile
4. View Recommendations

## 3.23 CV Portfolio
1. Manage CV Versions
2. Find Best-Fit CV for JD
3. Edit CV & Export PDF

## 3.24 Job Posts & Applications
1. Manage Job Posts
2. Browse Public Job Posts
3. Report & Hide Job Post
4. Apply & Withdraw Application
5. Review Applications
6. View Competency Gap for Job
7. Hide Reported Job Post
8. Withdraw Application

## 3.25 Partner Companies
1. Create Company & Invite Moderator
2. Suspend or Reactivate Company

## 3.26 Company Evaluation
1. Review AI-Generated Question
2. Build Company Rubric
3. Approve or Return Company Rubric
4. Generate or Upload Company Questions
5. Batch Approve / Reject Company Questions
6. Review Company Question
7. AI Review Company Rubric

## 3.27 AI Quality Loop
1. Aggregate Review Feedback
2. Approve or Reject AI Improvement
3. View Quality Dashboard
4. Backtest AI Improvement Proposal

## 3.28 Learning Path
1. Propose & Accept Learning Path
2. Pay Learning Path by Bank Transfer
3. Schedule Session & Record Outcome
4. Cancel or Miss Learning Path Session
5. Cancel Learning Path by Admin
6. Accept or Request Revision of Learning Path
7. Schedule Learning Path Session
8. Confirm Learning Path Transfer by Admin

## 3.29 Company Practice
1. Configure Practice Program
2. Start Practice Package
3. Pay Practice Package by Bank Transfer
4. Schedule Practice Round
5. Join Practice Meeting & Guest Link
6. Record Round Outcome
7. Cancel Practice Package & Refund
8. Manage Company Practice Finance & Payout
9. Confirm Practice Transfer by Admin
10. Join Practice Meeting
11. Cancel Unpaid Practice Package

## 3.30 Mentor Booking
1. Book Mentor
2. Submit Bank Transfer for Booking
3. View My Bookings
4. Reschedule Booking
5. Cancel Booking
6. Confirm Booking by Mentor
7. Complete Booking & Save Notes
8. Cancel Booking by Mentor & Resolve Refund
9. Sweep Stale Bookings
10. Send Booking Reminders
