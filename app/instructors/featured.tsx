import Link from "next/link";
import { featuredPeople } from "./data";
import { PersonCard } from "./person";
import s from "./people.module.css";

export default async function Featured() {
  const people = await featuredPeople().catch(() => []);
  if (!people.length) return null;
  const gridClass =
    people.length <= 2
      ? `${s.grid} ${s.gridCompact}`
      : `${s.grid} ${s.home}`;
  return (
    <section className="section container">
      <div className="section-head">
        <div>
          <span className="kicker">محاضرونا</span>
          <h2>
            تعرّف على نخبة <em>محاضري المنصور</em>
          </h2>
        </div>
        <p>
          محاضرون يجمعون بين الأساس الأكاديمي القوي والتطبيق العملي لمساعدتك تبني
          مهارات حقيقية وتتفوق في دراستك.
        </p>
      </div>
      <div className={gridClass}>
        {people.map((person) => (
          <PersonCard person={person} key={person.slug} home />
        ))}
      </div>
      <div className="all-courses-link">
        <Link href="/instructors">عرض كل المحاضرين</Link>
      </div>
    </section>
  );
}
