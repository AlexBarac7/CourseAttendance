# ePrezent · Portal Universitar

These mockups use isolated browser fixtures. The projection uses a non-session QR placeholder. No account credentials, real attendance records or live codes belong here.

| Screen | Layout | Primary action |
| --- | --- | --- |
| [Welcome](home.png) · [Mobile](home-mobile.png) | Centered wordmark and three attendance highlights over indigo waves | Go to sign-in |
| [Sign-in](login.png) · [Mobile](login-mobile.png) | Translucent form with persistent labels and a single sign-in method | Sign in |
| [Instructor](instructor.png) | Course navigation below the brand, account at the bottom of the navy sidebar, course and group selection, chronological rows | Start attendance |
| [Roster](roster.png) | Course and workbook inputs above the account status table | Import a workbook |
| [Session](session.png) | Attendance count, late arrivals and individual status labels | Project a QR code |
| [Student](student.png) | Active sessions first, history by subject, bottom navigation | Choose a session |
| [Student footer](student-footer.png) | End of the timetable above the fixed mobile navigation | Return to a workspace via the bottom bar |
| [Scanner](scanner.png) | One column, camera above manual entry | Scan or enter six digits |
| [Projection](projection.png) | White QR area, tabular digits, countdown, no global navigation | Read the code |

The [public pages](../../app/components/layout/public-page.tsx) share a decorative background and footer. Only the [home page](../../app/page.tsx) shows attendance highlights. The sign-in form stays centered at all screen sizes.

The shared [footer](../../app/components/layout/footer.tsx) follows page content on public and authenticated screens. The projection omits it. The authenticated workspace uses a soft indigo gradient with curved accents at opposite corners behind the content, and the navy sidebar fades into a deeper indigo.

Use the palette and type scale in [globals.css](../../app/globals.css). Use the light indigo surface for selection and the darker indigo for actions. Labels and icons distinguish states without relying on color. On small screens the instructor menu becomes a modal drawer. The student scan shortcut targets the active sessions section so the student chooses the correct meeting.
