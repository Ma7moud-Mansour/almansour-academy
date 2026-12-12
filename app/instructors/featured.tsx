import Link from "next/link";
import { featuredPeople } from "./data";
import { PersonCard } from "./person";
import s from "./people.module.css";
export default async function Featured() {
  const people = await featuredPeople().catch(() => []);
  if (!people.length) return null;
  return (
    <section className="section container">
      <div className="section-head">
        <div>
          <span className="kicker">محاضرونا</span>
          <h2>
            تعرّف على نخبة <em>محاضري المنصور</em>
          </h2>
        </div>
      </div>
      <div className={s.grid + " " + s.home}>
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
