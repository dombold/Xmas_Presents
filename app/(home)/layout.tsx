import SectionShell from "@/components/SectionShell";

export default function HomeLayout({ children }: LayoutProps<"/">) {
  return <SectionShell section="home">{children}</SectionShell>;
}
