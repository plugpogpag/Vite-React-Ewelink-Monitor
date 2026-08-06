import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import 'dayjs/locale/th';
import buddhistEra from 'dayjs/plugin/buddhistEra';
import localizedFormat from 'dayjs/plugin/localizedFormat';
import relativeTime from 'dayjs/plugin/relativeTime';
import thTH from 'antd/es/date-picker/locale/th_TH';
import type { PickerLocale } from 'antd/es/date-picker/generatePicker';

dayjs.extend(utc);
dayjs.extend(buddhistEra);
dayjs.extend(localizedFormat);
dayjs.extend(relativeTime);
dayjs.locale('th');

/** Ant Design DatePicker — แสดงปี พ.ศ. (BBBB) ทั้งช่อง input และ panel */
export const beDatePickerLocale: PickerLocale = {
  ...thTH,
  lang: {
    ...thTH.lang,
    fieldDateFormat: 'BBBB-MM-DD',
    fieldDateTimeFormat: 'BBBB-MM-DD HH:mm',
    yearFormat: 'BBBB',
    cellYearFormat: 'BBBB',
    monthFormat: 'MMM',
    monthBeforeYear: false,
  },
};

export default dayjs;
