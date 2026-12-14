import Link from "next/link";
import { featuredPeople } from "./data";
import { PersonCard } from "./person";
import s from "./people.module.css";

export default async function Featured() {
  const people = await featuredPeople().catch(() => {
    console.warn("Featured instructors unavailable");
    return null;
  });
  if (people === null)
    return (
      <div className="all-courses-link">
        <Link href="/instructors">عرض كل المحاضرين</Link>
      </div>
    );
  if (!people.length) return null;
  const gridClass =
    people.length <= 2 ? `${s.grid} ${s.gridCompact}` : `${s.grid} ${s.home}`;
  return (
    <section className={"section container " + s.spotlight}>
      <div className="section-head">
        <div>
          <span className="kicker">محاضرونا</span>
          <h2>
            تعرّف على نخبة <em>محاضري المنصور</em>
          </h2>
        </div>
        <Link className={s.toolbarReset} href="/instructors">
          عرض كل المحاضرين ←
        </Link>
      </div>
      <div className={gridClass}>
        {people.map((person) => (
          <PersonCard person={person} key={person.slug} home />
        ))}
      </div>
    </section>
  );
}
