import { describe, expect, it } from "vitest";
import { grouped, periodRange, ratingDelta, recentXEntries, type Period } from "@/lib/remoof-view";
describe("Detective display and reflection",()=>{
  it("uses the actual month end, including leap February",()=>{
    expect(periodRange({date:"2024-02-29",year:2024,month:2,week:5})).toMatchObject({from:"2024-02-29",to:"2024-02-29"});
    expect(periodRange({date:"2025-02-28",year:2025,month:2,week:4})).toMatchObject({from:"2025-02-22",to:"2025-02-28"});
    expect(periodRange({date:"2025-12-30",year:2025,month:12,week:5})).toMatchObject({from:"2025-12-29",to:"2025-12-31"});
  });
  it("groups repeated periods without reordering them",()=>{
    const first:Period={date:"2024-03-08",year:2024,month:3,week:2};
    const second:Period={date:"2025-01-03",year:2025,month:1,week:1};
    const duplicate={...first,date:"2024-03-12"};
    expect(grouped([first,second,duplicate])).toEqual([duplicate,second]);
    expect(grouped([])).toEqual([]);
  });
  it("preserves zero ratings and never fills in missing values",()=>{
    expect(ratingDelta(0,12)).toBe(12);
    expect(ratingDelta(50,0)).toBe(-50);
    expect(ratingDelta(0,0)).toBe(0);
    expect(ratingDelta(undefined,50)).toBeNull();
    expect(ratingDelta(50,undefined)).toBeNull();
  });
  it("finds only recent person-linked X notes with explicit matching words",()=>{
    const make=(id:number,entry_date:string,text:string,personId:number|null=1)=>({id,entry_date,xNotes:[{personId,name:"Example",text}]});
    const rows=[make(1,"2026-01-08","Felt très anxious"),make(2,"2026-01-02","anxious"),make(3,"2026-01-01","anxious"),make(4,"2026-01-09","anxious"),make(5,"2026-01-08","anxiously"),make(6,"2026-01-08","anxious",null),make(7,"2026-01-08","Feeling let down")];
    expect(recentXEntries(rows,"2026-01-08",["anxious","let down"]).map(e=>e.id)).toEqual([7,1,2]);
    expect(recentXEntries(rows,"2026-01-08",["tres"]).map(e=>e.id)).toEqual([1]);
    expect(recentXEntries(rows,"2026-01-08",[])).toEqual([]);
  });
});
