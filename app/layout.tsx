import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CourseAttendance",
  description: "Attendance for university courses and labs.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
