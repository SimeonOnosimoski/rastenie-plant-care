import type { Plant } from "./types";
import { addDaysISO, todayISO } from "./lib/dates";
import { newId } from "./lib/id";

/** Две реални македонски растенија за прво пуштање на апликацијата. */
export function makeSamplePlants(): Plant[] {
  const today = todayISO();
  return [
    {
      id: newId(),
      nickname: "Босилек на прозорец",
      commonNameMk: "Босилек",
      latinName: "Ocimum basilicum",
      shortSummaryMk:
        "Босилекот е брз, миришлив и неверојатно благодарен — колку повеќе го берете, толку погусто расте.",
      schedules: {
        wateringDays: 2,
        mistingDays: null, // не го сака мокрото лисје
        fertilizingDays: 14,
        rotatingDays: 3,
      },
      // Вчера — за веднаш да се види задача во „Денес“.
      nextWaterDate: addDaysISO(today, -1),
      nextMistDate: null,
      nextFertilizeDate: addDaysISO(today, 7),
      nextRotateDate: today,
      quickBadgesMk: {
        waterLevel: "Често",
        lightLevel: "Светло без директно сонце",
        humidityLevel: "Нормална",
        difficulty: "Лесно за нега",
      },
      careGuideMk: {
        wateringDetail:
          "Поливајте со млака вода кога горниот сантиметар земја е сув на допир — најчесто на секои два дена. Лете поливајте почесто, а зиме поретко. Не оставајте вода во чинијата под саксијата.",
        lightAndSpot:
          "Светол прозорец со по неколку часа меко утринско сонце. Чувајте го подалеку од промаи и од топлината на радијатор.",
        humidityAndLeaves:
          "Не го прскајте лисјето — босилекот тоа не го сака. Кујнската влажност му е доволна; жолтите лисја отстранувајте ги веднаш.",
        feedingAndSoil:
          "Ѓубрете на секои две недели со слаб течен прихрана за билки. Пресадете во поголема саксија кога корените ќе излезат од дното.",
        pruningAndCare:
          "Штипнете ги врвовите секоја недела за да се грана погусто, а цветните пупки отстранувајте ги веднаш за лисјата да останат миризливи.",
        commonMistake:
          "Најчеста грешка е да се полева со големи количини наеднаш — коренот гние ако земјата постојано е мокра. Поливајте често, но со малку вода.",
        toxicityWarning: null,
      },
      photos: [],
      diagnoses: [],
    },
    {
      id: newId(),
      nickname: "Мушкатла на балкон",
      commonNameMk: "Мушкатла",
      latinName: "Pelargonium zonale",
      shortSummaryMk:
        "Мушкатлата е балконска кралица — непретенциозна, но со цвеќе што не се предава од пролет до есен.",
      schedules: {
        wateringDays: 3,
        mistingDays: null, // мрази мокри лисја
        fertilizingDays: 21,
        rotatingDays: 4,
      },
      nextWaterDate: addDaysISO(today, 2),
      nextMistDate: null,
      // Вчера — за демо на задача „Прихрана“.
      nextFertilizeDate: addDaysISO(today, -1),
      nextRotateDate: addDaysISO(today, 1),
      quickBadgesMk: {
        waterLevel: "Умерено",
        lightLevel: "Директно сонце",
        humidityLevel: "Сув воздух",
        difficulty: "Лесно за нега",
      },
      careGuideMk: {
        wateringDetail:
          "Поливајте обилно само кога земјата целосно ќе се исуши — на секои три-четири дена лете, а зиме многу поретко. Поливајте ја земјата, никогаш лисјата.",
        lightAndSpot:
          "Најсончевото место на балконот — најмалку шест часа сонце на ден. На есен пазете ја од силни промаи.",
        humidityAndLeaves:
          "Никогаш не ја прскајте — мокрите лисја добиваат сиви дамки и гнијат. Преветното цвеќе отстранувајте го заедно со стеблото.",
        feedingAndSoil:
          "Ѓубрете на три недели со течна прихрана за цветни растенија за постојано цветање; пресадувајте на пролет ако саксијата стане тесна.",
        pruningAndCare:
          "На пролет кастрете ја пократко за да се разгране, а редовно отстранувајте ги сувите лисја за растението слободно да дише.",
        commonMistake:
          "Најчеста грешка е прскање на лисјата или поливање додека тацната стои полна со вода — мушкатлата веднаш жолтеет од тоа.",
        toxicityWarning:
          "Може да предизвика блага желудечна вознемиреност кај мачки и кучиња ако ја каснат. Чувајте ја надвор од дофат на мали деца.",
      },
      photos: [],
      diagnoses: [],
    },
  ];
}
