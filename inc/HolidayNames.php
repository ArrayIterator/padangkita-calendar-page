<?php

declare(strict_types=1);

namespace Padangkita\CalendarPage;

/*
 * Holiday name translations by concept. Official packs keep the
 * government wording; this layer only changes how a name is
 * displayed when the visitor picks another calendar language.
 * Proper names (Pancasila, Juneteenth, Seollal, ...) stay as they
 * are in every language. Unknown names fall back to the official
 * wording, never to an invented translation.
 */
final class HolidayNames
{
    /** @var string[] */
    private const LANGUAGES = ['en', 'id', 'es', 'fr', 'de', 'pt',
        'nl', 'ja', 'ko', 'zh', 'hi', 'ms'];

    public static function translate(
        string $name,
        string $language,
        ?string $country = null
    ): string {
        if ($country !== null) {
            $override = HolidayOverrides::translation($country, $name, $language);
            if ($override !== null) {
                return $override;
            }
        }
        return self::builtIn($name, $language);
    }

    public static function builtIn(string $name, string $language): string
    {
        $concept = self::concept($name);
        if ($concept === null) {
            return $name;
        }
        $row = self::concepts()[$concept] ?? null;
        if ($row === null) {
            return $name;
        }
        $index = array_search($language, self::LANGUAGES, true);
        $text = $index === false ? $row[0] : ($row[$index] ?? $row[0]);
        if (preg_match_all('/\b(1[0-9]{3}|2[0-9]{3})\b/', $name, $years)
            && !str_contains($text, (string) end($years[1]))) {
            $text .= ' ' . end($years[1]);
        }
        return $text;
    }

    /**
     * @param string[] $names Official names.
     * @param string[] $languages Calendar languages to include.
     * @return array<string, array<string, string>>
     */
    public static function translationsFor(
        array $names,
        array $languages,
        ?string $country = null
    ): array {
        $map = [];
        foreach (array_unique($names) as $name) {
            $row = [];
            foreach (array_unique(array_merge(['en'], $languages)) as $language) {
                $row[$language] = self::translate($name, $language, $country);
            }
            $map[$name] = $row;
        }
        return $map;
    }

    private static function concept(string $name): ?string
    {
        $patterns = [
            '/isra mi/i' => 'isra_miraj',
            '/spring festival eve/i' => 'lunar_new_year_eve',
            '/imlek|chinese new year/i' => 'chinese_new_year',
            '/spring festival|seollal/i' => 'lunar_new_year',
            '/nyepi/i' => 'nyepi',
            '/idul fitri|id-ul-fitr|hari raya puasa|aidilfitri/i' => 'eid_fitr',
            '/idul adha|id-ul-zuha|bakrid|hari raya qurban|aidiladha/i' => 'eid_adha',
            '/wafat yesus|good friday/i' => 'good_friday',
            '/kebangkitan yesus|paskah|easter sunday/i' => 'easter_sunday',
            '/easter monday/i' => 'easter_monday',
            '/buruh|labour day|labor day|workers\' day|international workers/i' => 'labour_day',
            '/kenaik.*yesus|ascension/i' => 'ascension',
            '/waisak|wesak|buddha purnima|buddha\'s birthday/i' => 'vesak',
            '/pancasila/i' => 'pancasila',
            '/muharam|muharram|maal hijrah/i' => 'islamic_new_year',
            '/maulid|milad-un-nabi|id-e-milad/i' => 'mawlid',
            '/proklamasi kemerdekaan/i' => 'independence_id',
            '/kelahiran yesus|christmas day \(substitute/i' => 'christmas',
            '/additional public holiday for christmas/i' => 'additional_christmas',
            '/additional public holiday for boxing/i' => 'additional_boxing',
            '/boxing day \(substitute/i' => 'boxing_day',
            '/second day of christmas|boxing day/i' => 'boxing_day',
            '/christmas/i' => 'christmas',
            '/tahun baru .*masehi|new year\'s day/i' => 'new_year',
            '/all saints/i' => 'all_saints',
            '/anzac/i' => 'anzac',
            '/armistice/i' => 'armistice',
            '/assumption/i' => 'assumption',
            '/australia day/i' => 'australia_day',
            '/autumnal equinox/i' => 'autumn_equinox',
            '/vernal equinox/i' => 'vernal_equinox',
            '/canada day/i' => 'canada_day',
            '/children\'s day/i' => 'childrens_day',
            '/citizens\' holiday/i' => 'citizens_holiday',
            '/chuseok/i' => 'chuseok',
            '/columbus/i' => 'columbus',
            '/coming of age/i' => 'coming_of_age',
            '/constitution memorial/i' => 'constitution_memorial',
            '/constitution day/i' => 'constitution_day',
            '/corpus christi/i' => 'corpus_christi',
            '/culture day/i' => 'culture_day',
            '/deepavali|diwali/i' => 'deepavali',
            '/dragon boat/i' => 'dragon_boat',
            '/dussehra|vijaya dashami/i' => 'dussehra',
            '/early may bank/i' => 'early_may_bank',
            '/emperor\'s birthday/i' => 'emperor_birthday',
            '/epiphany/i' => 'epiphany',
            '/freedom day/i' => 'freedom_day',
            '/german unity/i' => 'german_unity',
            '/greenery/i' => 'greenery',
            '/guru nanak/i' => 'guru_nanak',
            '/hangeul/i' => 'hangeul',
            '/king\'s day/i' => 'king_day',
            '/liberation day/i' => 'liberation',
            '/mahavir/i' => 'mahavir',
            '/malaysia day/i' => 'malaysia_day',
            '/marine day/i' => 'marine_day',
            '/memorial day/i' => 'memorial',
            '/mid-autumn/i' => 'mid_autumn',
            '/mountain day/i' => 'mountain',
            '/truth and reconciliation/i' => 'truth_reconciliation',
            '/national day of spain/i' => 'spain_national',
            '/national foundation/i' => 'foundation_day',
            '/election day/i' => 'election_day',
            '/portugal day/i' => 'portugal_day',
            '/qingming/i' => 'qingming',
            '/ram navami/i' => 'ram_navami',
            '/remembrance/i' => 'remembrance',
            '/republic day/i' => 'republic_day',
            '/respect for the aged/i' => 'aged_day',
            '/restoration of independence/i' => 'restoration_independence',
            '/showa/i' => 'showa',
            '/sports day/i' => 'sports',
            '/spring bank/i' => 'spring_bank',
            '/substitute holiday/i' => 'substitute_holiday',
            '/summer bank/i' => 'summer_bank',
            '/labor thanksgiving/i' => 'labor_thanksgiving',
            '/thanksgiving/i' => 'thanksgiving',
            '/veterans/i' => 'veterans',
            '/victoria day/i' => 'victoria',
            '/victory day/i' => 'victory',
            '/washington/i' => 'washington',
            '/whit monday/i' => 'whit_monday',
            '/whit sunday/i' => 'whit_sunday',
            '/ambedkar/i' => 'ambedkar',
            '/martin luther king/i' => 'mlk',
            '/yang di-pertuan agong/i' => 'agong',
            '/gandhi/i' => 'gandhi',
            '/janmashtami/i' => 'janmashtami',
            '/juneteenth/i' => 'juneteenth',
            '/^holi$/i' => 'holi',
            '/independence movement/i' => 'independence_movement',
            '/immaculate conception/i' => 'immaculate_conception',
            '/independence day/i' => 'independence',
            '/national day/i' => 'national_day',
        ];
        foreach ($patterns as $pattern => $concept) {
            if (preg_match($pattern, $name)) {
                return $concept;
            }
        }
        return null;
    }

    /**
     * One row per concept, in LANGUAGES order:
     * en, id, es, fr, de, pt, nl, ja, ko, zh, hi, ms.
     *
     * @return array<string, string[]>
     */
    private static function concepts(): array
    {
        return [
            'new_year' => ['New Year\'s Day', 'Tahun Baru', 'Año Nuevo', 'Jour de l\'An', 'Neujahr', 'Ano Novo', 'Nieuwjaar', '元日', '신정', '元旦', 'नव वर्ष', 'Tahun Baharu'],
            'isra_miraj' => ['Isra and Mi\'raj of Prophet Muhammad', 'Isra Mikraj Nabi Muhammad', 'Isra y Miraj del Profeta Muhammad', 'Isra et Miraj du Prophète Muhammad', 'Isra und Miradsch des Propheten Muhammad', 'Isra e Miraj do Profeta Muhammad', 'Isra en Miraj van de Profeet Muhammad', '預言者ムハンマドのイスラーとミウラージュ', '예언자 무함마드의 이스라와 미라지', '先知穆罕默德登霄节', 'पैगंबर मुहम्मद की इसरा और मेराज', 'Israk dan Mikraj Nabi Muhammad'],
            'chinese_new_year' => ['Chinese New Year', 'Tahun Baru Imlek', 'Año Nuevo Chino', 'Nouvel An chinois', 'Chinesisches Neujahr', 'Ano Novo Chinês', 'Chinees Nieuwjaar', '旧正月', '설날', '春节', 'चीनी नव वर्ष', 'Tahun Baharu Cina'],
            'lunar_new_year' => ['Lunar New Year', 'Tahun Baru Imlek', 'Año Nuevo Lunar', 'Nouvel An lunaire', 'Mondneujahr', 'Ano Novo Lunar', 'Maannieuwjaar', '旧正月', '설날', '春节', 'चंद्र नव वर्ष', 'Tahun Baharu Cina'],
            'lunar_new_year_eve' => ['Lunar New Year\'s Eve', 'Malam Tahun Baru Imlek', 'Víspera del Año Nuevo Lunar', 'Veille du Nouvel An lunaire', 'Vorabend des Mondneujahrs', 'Véspera do Ano Novo Lunar', 'Oudejaarsavond van het maannieuwjaar', '旧正月の大晦日', '설날 전날', '除夕', 'चंद्र नव वर्ष की पूर्व संध्या', 'Malam Tahun Baharu Cina'],
            'nyepi' => ['Nyepi (Saka New Year)', 'Hari Suci Nyepi (Tahun Baru Saka)', 'Nyepi (Año Nuevo Saka)', 'Nyepi (Nouvel An Saka)', 'Nyepi (Saka-Neujahr)', 'Nyepi (Ano Novo Saka)', 'Nyepi (Saka-nieuwjaar)', 'ニュピ（サカ暦新年）', '녜피 (사카 새해)', '安息日（塞迦新年）', 'न्येपी (शक नव वर्ष)', 'Nyepi (Tahun Baharu Saka)'],
            'eid_fitr' => ['Eid al-Fitr', 'Idul Fitri', 'Eid al-Fitr', 'Aïd el-Fitr', 'Eid al-Fitr', 'Eid al-Fitr', 'Eid-al-Fitr', 'イード・アル＝フィトル', '이드 알피트르', '开斋节', 'ईद-उल-फ़ितर', 'Hari Raya Aidilfitri'],
            'eid_adha' => ['Eid al-Adha', 'Idul Adha', 'Eid al-Adha', 'Aïd el-Kébir', 'Eid al-Adha', 'Eid al-Adha', 'Eid-al-Adha', 'イード・アル＝アドハー', '이드 알아드하', '古尔邦节', 'ईद-उल-अज़हा', 'Hari Raya Aidiladha'],
            'good_friday' => ['Good Friday', 'Wafat Yesus Kristus', 'Viernes Santo', 'Vendredi saint', 'Karfreitag', 'Sexta-feira Santa', 'Goede Vrijdag', '聖金曜日', '성금요일', '耶稣受难日', 'गुड फ्राइडे', 'Jumaat Agung'],
            'easter_sunday' => ['Easter Sunday', 'Paskah', 'Domingo de Pascua', 'Dimanche de Pâques', 'Ostersonntag', 'Domingo de Páscoa', 'Eerste Paasdag', '復活祭', '부활절', '复活节', 'ईस्टर रविवार', 'Ahad Paskah'],
            'easter_monday' => ['Easter Monday', 'Senin Paskah', 'Lunes de Pascua', 'Lundi de Pâques', 'Ostermontag', 'Segunda-feira de Páscoa', 'Tweede Paasdag', 'イースターマンデー', '부활절 월요일', '复活节星期一', 'ईस्टर सोमवार', 'Isnin Paskah'],
            'labour_day' => ['Labour Day', 'Hari Buruh', 'Día del Trabajo', 'Fête du Travail', 'Tag der Arbeit', 'Dia do Trabalhador', 'Dag van de Arbeid', 'メーデー', '노동절', '劳动节', 'मज़दूर दिवस', 'Hari Pekerja'],
            'ascension' => ['Ascension Day', 'Kenaikan Yesus Kristus', 'Día de la Ascensión', 'Ascension', 'Christi Himmelfahrt', 'Dia da Ascensão', 'Hemelvaartsdag', '昇天祭', '승천일', '耶稣升天节', 'स्वर्गारोहण दिवस', 'Hari Kenaikan'],
            'vesak' => ['Vesak Day', 'Hari Raya Waisak', 'Día de Vesak', 'Vesak', 'Vesak', 'Dia de Vesak', 'Vesak', 'ウェーサーカ祭', '부처님 오신 날', '卫塞节', 'बुद्ध पूर्णिमा', 'Hari Wesak'],
            'pancasila' => ['Pancasila Day', 'Hari Lahir Pancasila', 'Día de Pancasila', 'Journée de Pancasila', 'Pancasila-Tag', 'Dia de Pancasila', 'Pancasila-dag', 'パンチャシラの日', '판차실라의 날', '潘查希拉日', 'पंचशील दिवस', 'Hari Pancasila'],
            'islamic_new_year' => ['Islamic New Year', 'Tahun Baru Islam', 'Año Nuevo Islámico', 'Nouvel An islamique', 'Islamisches Neujahr', 'Ano Novo Islâmico', 'Islamitisch Nieuwjaar', 'イスラム暦新年', '이슬람 새해', '伊斯兰新年', 'इस्लामी नव वर्ष', 'Awal Muharam'],
            'mawlid' => ['Prophet Muhammad\'s Birthday', 'Maulid Nabi Muhammad', 'Nacimiento del Profeta Muhammad', 'Naissance du Prophète Muhammad', 'Geburtstag des Propheten Muhammad', 'Aniversário do Profeta Muhammad', 'Geboortedag van de Profeet Muhammad', '預言者ムハンマド生誕祭', '예언자 무함마드 탄신일', '先知穆罕默德诞辰', 'पैगंबर मुहम्मद का जन्मदिन', 'Maulidur Rasul'],
            'independence_id' => ['Independence Day', 'Proklamasi Kemerdekaan', 'Día de la Independencia', 'Jour de l\'Indépendance', 'Unabhängigkeitstag', 'Dia da Independência', 'Onafhankelijkheidsdag', '独立記念日', '독립기념일', '独立日', 'स्वतंत्रता दिवस', 'Hari Kemerdekaan'],
            'independence' => ['Independence Day', 'Hari Kemerdekaan', 'Día de la Independencia', 'Jour de l\'Indépendance', 'Unabhängigkeitstag', 'Dia da Independência', 'Onafhankelijkheidsdag', '独立記念日', '독립기념일', '独立日', 'स्वतंत्रता दिवस', 'Hari Kemerdekaan'],
            'christmas' => ['Christmas Day', 'Kelahiran Yesus Kristus', 'Navidad', 'Noël', 'Weihnachten', 'Natal', 'Kerstmis', 'クリスマス', '크리스마스', '圣诞节', 'क्रिसमस', 'Hari Krismas'],
            'boxing_day' => ['Boxing Day', 'Hari Kedua Natal', 'Día de San Esteban', 'Lendemain de Noël', 'Zweiter Weihnachtstag', 'Dia de Santo Estêvão', 'Tweede Kerstdag', 'ボクシング・デー', '박싱 데이', '节礼日', 'बॉक्सिंग डे', 'Hari Kedua Krismas'],
            'additional_christmas' => ['Additional public holiday for Christmas Day', 'Hari libur tambahan untuk Natal', 'Feriado adicional por Navidad', 'Jour férié supplémentaire pour Noël', 'Zusätzlicher Feiertag für Weihnachten', 'Feriado adicional pelo Natal', 'Extra feestdag voor Kerstmis', 'クリスマスの追加祝日', '크리스마스 추가 공휴일', '圣诞节额外假期', 'क्रिसमस के लिए अतिरिक्त अवकाश', 'Cuti tambahan untuk Krismas'],
            'additional_boxing' => ['Additional public holiday for Boxing Day', 'Hari libur tambahan untuk Hari Kedua Natal', 'Feriado adicional por San Esteban', 'Jour férié supplémentaire pour le lendemain de Noël', 'Zusätzlicher Feiertag für den zweiten Weihnachtstag', 'Feriado adicional pelo Dia de Santo Estêvão', 'Extra feestdag voor Tweede Kerstdag', 'ボクシング・デーの追加祝日', '박싱 데이 추가 공휴일', '节礼日额外假期', 'बॉक्सिंग डे के लिए अतिरिक्त अवकाश', 'Cuti tambahan untuk Hari Kedua Krismas'],
            'all_saints' => ['All Saints\' Day', 'Hari Semua Orang Kudus', 'Día de Todos los Santos', 'Toussaint', 'Allerheiligen', 'Dia de Todos os Santos', 'Allerheiligen', '諸聖人の日', '모든 성인 대축일', '万圣节', 'सभी संतों का दिन', 'Hari Semua Orang Kudus'],
            'anzac' => ['Anzac Day', 'Hari Anzac', 'Día ANZAC', 'Journée de l\'ANZAC', 'ANZAC-Tag', 'Dia ANZAC', 'ANZAC-dag', 'アンザック・デー', '안작 데이', '澳新军团日', 'एंज़ैक दिवस', 'Hari ANZAC'],
            'armistice' => ['Armistice Day', 'Hari Gencatan Senjata', 'Día del Armisticio', 'Armistice', 'Waffenstillstandstag', 'Dia do Armistício', 'Wapenstilstandsdag', '休戦記念日', '휴전 기념일', '停战日', 'युद्धविराम दिवस', 'Hari Gencatan Senjata'],
            'assumption' => ['Assumption Day', 'Hari Kenaikan Bunda Maria', 'Día de la Asunción', 'Assomption', 'Mariä Himmelfahrt', 'Dia da Assunção', 'Maria-Tenhemelopneming', '聖母被昇天祭', '성모 승천 대축일', '圣母升天节', 'माता मरियम का स्वर्गारोहण', 'Hari Kenaikan Bunda Maria'],
            'australia_day' => ['Australia Day', 'Hari Australia', 'Día de Australia', 'Journée de l\'Australie', 'Australientag', 'Dia da Austrália', 'Australiëdag', 'オーストラリア・デー', '오스트레일리아 데이', '澳大利亚日', 'ऑस्ट्रेलिया दिवस', 'Hari Australia'],
            'autumn_equinox' => ['Autumnal Equinox Day', 'Hari Ekuinoks Musim Gugur', 'Equinoccio de otoño', 'Équinoxe d\'automne', 'Herbst-Tagundnachtgleiche', 'Equinócio de outono', 'Herfstequinox', '秋分の日', '추분', '秋分', 'शरद विषुव', 'Ekuinoks musim luruh'],
            'vernal_equinox' => ['Vernal Equinox Day', 'Hari Ekuinoks Musim Semi', 'Equinoccio de primavera', 'Équinoxe de printemps', 'Frühlings-Tagundnachtgleiche', 'Equinócio de primavera', 'Lente-equinox', '春分の日', '춘분', '春分', 'वसंत विषुव', 'Ekuinoks musim bunga'],
            'canada_day' => ['Canada Day', 'Hari Kanada', 'Día de Canadá', 'Fête du Canada', 'Kanada-Tag', 'Dia do Canadá', 'Canada-dag', 'カナダ・デー', '캐나다 데이', '加拿大日', 'कनाडा दिवस', 'Hari Kanada'],
            'childrens_day' => ['Children\'s Day', 'Hari Anak', 'Día del Niño', 'Journée des enfants', 'Kindertag', 'Dia da Criança', 'Kinderdag', 'こどもの日', '어린이날', '儿童节', 'बाल दिवस', 'Hari Kanak-kanak'],
            'citizens_holiday' => ['Citizens\' Holiday', 'Hari Libur Warga', 'Día festivo ciudadano', 'Jour férié des citoyens', 'Bürgerfeiertag', 'Feriado do cidadão', 'Burgerfeestdag', '国民の休日', '국민의 휴일', '国民假日', 'नागरिक अवकाश', 'Cuti warganegara'],
            'chuseok' => ['Chuseok', 'Chuseok', 'Chuseok', 'Chuseok', 'Chuseok', 'Chuseok', 'Chuseok', '秋夕', '추석', '中秋节', 'चुसोक', 'Chuseok'],
            'columbus' => ['Columbus Day', 'Hari Columbus', 'Día de Colón', 'Journée de Christophe Colomb', 'Kolumbus-Tag', 'Dia de Colombo', 'Columbusdag', 'コロンブス・デー', '콜럼버스 데이', '哥伦布日', 'कोलंबस दिवस', 'Hari Columbus'],
            'coming_of_age' => ['Coming of Age Day', 'Hari Kedewasaan', 'Día de la Mayoría de Edad', 'Jour de la majorité', 'Tag der Volljährigkeit', 'Dia da Maioridade', 'Dag van de Meerderjarigheid', '成人の日', '성인의 날', '成人节', 'वयस्कता दिवस', 'Hari Kedewasaan'],
            'constitution_day' => ['Constitution Day', 'Hari Konstitusi', 'Día de la Constitución', 'Jour de la Constitution', 'Tag der Verfassung', 'Dia da Constituição', 'Grondwetsdag', '憲法記念日', '제헌절', '宪法日', 'संविधान दिवस', 'Hari Perlembagaan'],
            'constitution_memorial' => ['Constitution Memorial Day', 'Hari Peringatan Konstitusi', 'Día Memorial de la Constitución', 'Jour commémoratif de la Constitution', 'Verfassungsgedenktag', 'Dia Memorial da Constituição', 'Grondwetsherdenkingsdag', '憲法記念日', '헌법기념일', '宪法纪念日', 'संविधान स्मृति दिवस', 'Hari Peringatan Perlembagaan'],
            'corpus_christi' => ['Corpus Christi', 'Hari Raya Tubuh Kristus', 'Corpus Christi', 'Fête-Dieu', 'Fronleichnam', 'Corpus Christi', 'Sacramentsdag', '聖体の祝日', '성체 대축일', '圣体节', 'कॉर्पस क्रिस्टी', 'Corpus Christi'],
            'culture_day' => ['Culture Day', 'Hari Budaya', 'Día de la Cultura', 'Journée de la culture', 'Tag der Kultur', 'Dia da Cultura', 'Cultuurdag', '文化の日', '문화의 날', '文化节', 'संस्कृति दिवस', 'Hari Budaya'],
            'deepavali' => ['Deepavali', 'Deepavali', 'Deepavali', 'Deepavali', 'Deepavali', 'Deepavali', 'Deepavali', 'ディーパーヴァリ', '디파발리', '屠妖节', 'दीपावली', 'Deepavali'],
            'dragon_boat' => ['Dragon Boat Festival', 'Festival Perahu Naga', 'Festival del Bote del Dragón', 'Fête des bateaux-dragons', 'Drachenbootfest', 'Festival do Barco-Dragão', 'Drakenbootfestival', '端午節', '단오', '端午节', 'ड्रैगन बोट उत्सव', 'Pesta Perahu Naga'],
            'dussehra' => ['Dussehra', 'Dussehra', 'Dussehra', 'Dussehra', 'Dussehra', 'Dussehra', 'Dussehra', 'ダシェラ', '두세라', '十胜节', 'दशहरा', 'Dussehra'],
            'early_may_bank' => ['Early May bank holiday', 'Hari libur bank awal Mei', 'Feriado bancario de principios de mayo', 'Jour férié bancaire de début mai', 'Bankfeiertag Anfang Mai', 'Feriado bancário do início de maio', 'Bankvakantie begin mei', '5月初めのバンクホリデー', '5월 초 은행 공휴일', '五月初银行假日', 'मई की शुरुआत की बैंक छुट्टी', 'Cuti bank awal Mei'],
            'emperor_birthday' => ['Emperor\'s Birthday', 'Ulang Tahun Kaisar', 'Cumpleaños del Emperador', 'Anniversaire de l\'empereur', 'Geburtstag des Kaisers', 'Aniversário do Imperador', 'Verjaardag van de keizer', '天皇誕生日', '천황 탄신일', '天皇诞辰', 'सम्राट का जन्मदिन', 'Hari Keputeraan Maharaja'],
            'epiphany' => ['Epiphany', 'Hari Raya Penampakan Tuhan', 'Epifanía', 'Épiphanie', 'Heilige Drei Könige', 'Epifania', 'Driekoningen', '公現祭', '주현절', '主显节', 'एपिफेनी', 'Epifani'],
            'freedom_day' => ['Freedom Day', 'Hari Kebebasan', 'Día de la Libertad', 'Jour de la liberté', 'Tag der Freiheit', 'Dia da Liberdade', 'Vrijheidsdag', '自由の日', '자유의 날', '自由日', 'स्वतंत्रता दिवस', 'Hari Kebebasan'],
            'german_unity' => ['German Unity Day', 'Hari Persatuan Jerman', 'Día de la Unidad Alemana', 'Jour de l\'unité allemande', 'Tag der Deutschen Einheit', 'Dia da Unidade Alemã', 'Dag van de Duitse Eenheid', 'ドイツ統一の日', '독일 통일의 날', '德国统一日', 'जर्मन एकता दिवस', 'Hari Perpaduan Jerman'],
            'greenery' => ['Greenery Day', 'Hari Penghijauan', 'Día del Verdor', 'Journée de la verdure', 'Tag des Grüns', 'Dia do Verde', 'Dag van het Groen', 'みどりの日', '녹음의 날', '绿之日', 'हरियाली दिवस', 'Hari Penghijauan'],
            'guru_nanak' => ['Guru Nanak\'s Birthday', 'Ulang Tahun Guru Nanak', 'Nacimiento de Guru Nanak', 'Naissance de Guru Nanak', 'Geburtstag von Guru Nanak', 'Aniversário de Guru Nanak', 'Geboortedag van Guru Nanak', 'グル・ナーナク生誕祭', '구루 나나크 탄신일', '古鲁那纳克诞辰', 'गुरु नानक जयंती', 'Hari Keputeraan Guru Nanak'],
            'hangeul' => ['Hangeul Day', 'Hari Hangeul', 'Día del Hangeul', 'Journée du hangeul', 'Hangeul-Tag', 'Dia do Hangeul', 'Hangeul-dag', 'ハングルの日', '한글날', '韩文日', 'हंगुल दिवस', 'Hari Hangeul'],
            'king_day' => ['King\'s Day', 'Hari Raja', 'Día del Rey', 'Fête du Roi', 'Königstag', 'Dia do Rei', 'Koningsdag', '国王の日', '국왕의 날', '国王节', 'राजा दिवस', 'Hari Raja'],
            'liberation' => ['Liberation Day', 'Hari Pembebasan', 'Día de la Liberación', 'Jour de la libération', 'Befreiungstag', 'Dia da Libertação', 'Bevrijdingsdag', '解放記念日', '광복절', '解放日', 'मुक्ति दिवस', 'Hari Pembebasan'],
            'mahavir' => ['Mahavir Jayanti', 'Mahavir Jayanti', 'Mahavir Jayanti', 'Mahavir Jayanti', 'Mahavir Jayanti', 'Mahavir Jayanti', 'Mahavir Jayanti', 'マハーヴィーラ・ジャヤンティ', '마하비르 자얀티', '大雄诞辰', 'महावीर जयंती', 'Mahavir Jayanti'],
            'malaysia_day' => ['Malaysia Day', 'Hari Malaysia', 'Día de Malasia', 'Journée de la Malaisie', 'Malaysia-Tag', 'Dia da Malásia', 'Maleisiëdag', 'マレーシア・デー', '말레이시아 데이', '马来西亚日', 'मलेशिया दिवस', 'Hari Malaysia'],
            'marine_day' => ['Marine Day', 'Hari Kelautan', 'Día del Mar', 'Journée de la mer', 'Tag des Meeres', 'Dia do Mar', 'Dag van de Zee', '海の日', '바다의 날', '海之日', 'समुद्र दिवस', 'Hari Laut'],
            'memorial' => ['Memorial Day', 'Hari Peringatan', 'Día de los Caídos', 'Journée du souvenir', 'Gedenktag', 'Dia da Memória', 'Herdenkingsdag', '戦没将兵追悼記念日', '현충일', '阵亡将士纪念日', 'स्मृति दिवस', 'Hari Peringatan'],
            'mid_autumn' => ['Mid-Autumn Festival', 'Festival Pertengahan Musim Gugur', 'Festival del Medio Otoño', 'Fête de la mi-automne', 'Mondfest', 'Festival do Meio do Outono', 'Midherfstfestival', '中秋節', '추석', '中秋节', 'मध्य-शरद उत्सव', 'Pesta Pertengahan Musim Luruh'],
            'mountain' => ['Mountain Day', 'Hari Gunung', 'Día de la Montaña', 'Journée de la montagne', 'Tag der Berge', 'Dia da Montanha', 'Dag van de Bergen', '山の日', '산의 날', '山之日', 'पर्वत दिवस', 'Hari Gunung'],
            'national_day' => ['National Day', 'Hari Nasional', 'Día Nacional', 'Fête nationale', 'Nationalfeiertag', 'Dia Nacional', 'Nationale feestdag', '建国記念日', '국경일', '国庆日', 'राष्ट्रीय दिवस', 'Hari Kebangsaan'],
            'truth_reconciliation' => ['National Day for Truth and Reconciliation', 'Hari Nasional Kebenaran dan Rekonsiliasi', 'Día Nacional de la Verdad y la Reconciliación', 'Journée nationale de la vérité et de la réconciliation', 'Nationaler Tag für Wahrheit und Versöhnung', 'Dia Nacional da Verdade e Reconciliação', 'Nationale Dag voor Waarheid en Verzoening', '真実と和解の国民の日', '진실과 화해의 날', '全国真相与和解日', 'सत्य और सुलह राष्ट्रीय दिवस', 'Hari Kebangsaan Kebenaran dan Pendamaian'],
            'spain_national' => ['National Day of Spain', 'Hari Nasional Spanyol', 'Fiesta Nacional de España', 'Fête nationale de l\'Espagne', 'Nationalfeiertag Spaniens', 'Dia Nacional da Espanha', 'Nationale feestdag van Spanje', 'スペイン国民の日', '스페인 국경일', '西班牙国庆日', 'स्पेन राष्ट्रीय दिवस', 'Hari Kebangsaan Sepanyol'],
            'foundation_day' => ['National Foundation Day', 'Hari Pendirian Nasional', 'Día de la Fundación Nacional', 'Jour de la fondation nationale', 'Staatsgründungstag', 'Dia da Fundação Nacional', 'Nationale stichtingsdag', '建国記念の日', '건국기념일', '建国纪念日', 'राष्ट्रीय स्थापना दिवस', 'Hari Penubuhan Kebangsaan'],
            'election_day' => ['Nationwide Local Election Day', 'Hari Pemilihan Lokal Nasional', 'Día de elecciones locales nacionales', 'Jour des élections locales nationales', 'Tag der landesweiten Kommunalwahlen', 'Dia das eleições locais nacionais', 'Landelijke lokale verkiezingsdag', '全国地方選挙の日', '전국동시지방선거일', '全国地方选举日', 'राष्ट्रव्यापी स्थानीय चुनाव दिवस', 'Hari Pilihan Raya Tempatan Kebangsaan'],
            'portugal_day' => ['Portugal Day', 'Hari Portugal', 'Día de Portugal', 'Journée du Portugal', 'Portugal-Tag', 'Dia de Portugal', 'Portugal-dag', 'ポルトガルの日', '포르투갈 데이', '葡萄牙日', 'पुर्तगाल दिवस', 'Hari Portugal'],
            'qingming' => ['Qingming Festival', 'Festival Qingming', 'Festival Qingming', 'Fête de Qingming', 'Qingming-Fest', 'Festival Qingming', 'Qingming-festival', '清明節', '청명절', '清明节', 'चिंगमिंग उत्सव', 'Pesta Qingming'],
            'ram_navami' => ['Ram Navami', 'Ram Navami', 'Ram Navami', 'Ram Navami', 'Ram Navami', 'Ram Navami', 'Ram Navami', 'ラーム・ナヴァミー', '람 나바미', '罗摩诞辰', 'राम नवमी', 'Ram Navami'],
            'remembrance' => ['Remembrance Day', 'Hari Peringatan', 'Día del Recuerdo', 'Jour du Souvenir', 'Volkstrauertag', 'Dia da Lembrança', 'Herdenkingsdag', '戦没者追悼記念日', '현충일', '阵亡将士纪念日', 'स्मरण दिवस', 'Hari Peringatan'],
            'republic_day' => ['Republic Day', 'Hari Republik', 'Día de la República', 'Jour de la République', 'Tag der Republik', 'Dia da República', 'Dag van de Republiek', '共和国記念日', '공화국의 날', '共和国日', 'गणतंत्र दिवस', 'Hari Republik'],
            'aged_day' => ['Respect for the Aged Day', 'Hari Penghormatan Lansia', 'Día del Respeto a los Mayores', 'Journée du respect des personnes âgées', 'Tag des Respekts vor Älteren', 'Dia do Respeito aos Idosos', 'Dag van respect voor ouderen', '敬老の日', '경로의 날', '敬老节', 'वृद्ध सम्मान दिवस', 'Hari Menghormati Warga Emas'],
            'restoration_independence' => ['Restoration of Independence Day', 'Hari Pemulihan Kemerdekaan', 'Día de la Restauración de la Independencia', 'Jour de la restauration de l\'indépendance', 'Tag der Wiederherstellung der Unabhängigkeit', 'Dia da Restauração da Independência', 'Dag van het herstel van de onafhankelijkheid', '独立回復記念日', '독립 회복의 날', '恢复独立日', 'स्वतंत्रता बहाली दिवस', 'Hari Pemulihan Kemerdekaan'],
            'showa' => ['Showa Day', 'Hari Showa', 'Día Showa', 'Journée Showa', 'Showa-Tag', 'Dia Showa', 'Showa-dag', '昭和の日', '쇼와의 날', '昭和之日', 'शोवा दिवस', 'Hari Showa'],
            'sports' => ['Sports Day', 'Hari Olahraga', 'Día del Deporte', 'Journée du sport', 'Tag des Sports', 'Dia do Desporto', 'Sportdag', 'スポーツの日', '체육의 날', '体育节', 'खेल दिवस', 'Hari Sukan'],
            'spring_bank' => ['Spring bank holiday', 'Hari libur bank musim semi', 'Feriado bancario de primavera', 'Jour férié bancaire de printemps', 'Bankfeiertag im Frühjahr', 'Feriado bancário de primavera', 'Bankvakantie in de lente', '春のバンクホリデー', '봄 은행 공휴일', '春季银行假日', 'वसंत बैंक छुट्टी', 'Cuti bank musim bunga'],
            'substitute_holiday' => ['Substitute Holiday', 'Hari Libur Pengganti', 'Feriado sustituto', 'Jour férié de substitution', 'Ersatzfeiertag', 'Feriado substituto', 'Vervangende feestdag', '振替休日', '대체공휴일', '补假', 'प्रतिस्थापन अवकाश', 'Cuti gantian'],
            'summer_bank' => ['Summer bank holiday', 'Hari libur bank musim panas', 'Feriado bancario de verano', 'Jour férié bancaire d\'été', 'Bankfeiertag im Sommer', 'Feriado bancário de verão', 'Bankvakantie in de zomer', '夏のバンクホリデー', '여름 은행 공휴일', '夏季银行假日', 'ग्रीष्म बैंक छुट्टी', 'Cuti bank musim panas'],
            'thanksgiving' => ['Thanksgiving Day', 'Hari Pengucapan Syukur', 'Día de Acción de Gracias', 'Action de grâce', 'Erntedankfest', 'Dia de Ação de Graças', 'Thanksgiving', '感謝祭', '추수감사절', '感恩节', 'धन्यवाद दिवस', 'Hari Kesyukuran'],
            'veterans' => ['Veterans Day', 'Hari Veteran', 'Día de los Veteranos', 'Journée des vétérans', 'Veteranentag', 'Dia dos Veteranos', 'Veteranendag', '退役軍人の日', '재향군인의 날', '退伍军人节', 'पूर्व सैनिक दिवस', 'Hari Veteran'],
            'victoria' => ['Victoria Day', 'Hari Victoria', 'Día de Victoria', 'Fête de la Reine', 'Victoria-Tag', 'Dia de Vitória', 'Victoria-dag', 'ヴィクトリア・デー', '빅토리아 데이', '维多利亚日', 'विक्टोरिया दिवस', 'Hari Victoria'],
            'victory' => ['Victory Day', 'Hari Kemenangan', 'Día de la Victoria', 'Jour de la Victoire', 'Tag des Sieges', 'Dia da Vitória', 'Overwinningsdag', '戦勝記念日', '전승 기념일', '胜利日', 'विजय दिवस', 'Hari Kemenangan'],
            'washington' => ['Washington\'s Birthday', 'Ulang Tahun Washington', 'Cumpleaños de Washington', 'Anniversaire de Washington', 'Geburtstag Washingtons', 'Aniversário de Washington', 'Verjaardag van Washington', 'ワシントン生誕祭', '워싱턴 탄신일', '华盛顿诞辰', 'वाशिंगटन का जन्मदिन', 'Hari Keputeraan Washington'],
            'whit_monday' => ['Whit Monday', 'Senin Pentakosta', 'Lunes de Pentecostés', 'Lundi de Pentecôte', 'Pfingstmontag', 'Segunda-feira de Pentecostes', 'Tweede Pinksterdag', '聖霊降臨祭の月曜日', '성령강림절 월요일', '圣灵降临节星期一', 'पेंटेकोस्ट सोमवार', 'Isnin Pentakosta'],
            'whit_sunday' => ['Whit Sunday', 'Minggu Pentakosta', 'Domingo de Pentecostés', 'Dimanche de Pentecôte', 'Pfingstsonntag', 'Domingo de Pentecostes', 'Eerste Pinksterdag', '聖霊降臨祭', '성령강림절', '圣灵降临节', 'पेंटेकोस्ट रविवार', 'Ahad Pentakosta'],
            'ambedkar' => ['Birthday of Dr. B. R. Ambedkar', 'Ulang Tahun Dr. B. R. Ambedkar', 'Nacimiento del Dr. B. R. Ambedkar', 'Naissance du Dr B. R. Ambedkar', 'Geburtstag von Dr. B. R. Ambedkar', 'Aniversário do Dr. B. R. Ambedkar', 'Geboortedag van dr. B. R. Ambedkar', 'B・R・アンベードカル生誕祭', 'B. R. 암베드카르 탄신일', '安贝德卡博士诞辰', 'डॉ. बी. आर. अम्बेडकर जयंती', 'Hari Keputeraan Dr. B. R. Ambedkar'],
            'mlk' => ['Birthday of Martin Luther King, Jr.', 'Ulang Tahun Martin Luther King Jr.', 'Nacimiento de Martin Luther King Jr.', 'Naissance de Martin Luther King Jr.', 'Geburtstag von Martin Luther King Jr.', 'Aniversário de Martin Luther King Jr.', 'Geboortedag van Martin Luther King Jr.', 'マーティン・ルーサー・キング・ジュニア生誕祭', '마틴 루터 킹 주니어 탄신일', '马丁·路德·金诞辰', 'मार्टिन लूथर किंग जूनियर का जन्मदिन', 'Hari Keputeraan Martin Luther King Jr.'],
            'agong' => ['Birthday of the Yang di-Pertuan Agong', 'Hari Keputeraan Yang di-Pertuan Agong', 'Cumpleaños del Yang di-Pertuan Agong', 'Anniversaire du Yang di-Pertuan Agong', 'Geburtstag des Yang di-Pertuan Agong', 'Aniversário do Yang di-Pertuan Agong', 'Verjaardag van de Yang di-Pertuan Agong', 'ヤン・ディ・プルトゥアン・アゴンの誕生日', '양 디푸르투안 아공 탄신일', '最高元首诞辰', 'यांग दी-पर्टुआन अगोंग का जन्मदिन', 'Hari Keputeraan Yang di-Pertuan Agong'],
            'gandhi' => ['Mahatma Gandhi\'s Birthday', 'Ulang Tahun Mahatma Gandhi', 'Nacimiento de Mahatma Gandhi', 'Naissance du Mahatma Gandhi', 'Geburtstag von Mahatma Gandhi', 'Aniversário de Mahatma Gandhi', 'Geboortedag van Mahatma Gandhi', 'マハトマ・ガンディー生誕祭', '마하트마 간디 탄신일', '圣雄甘地诞辰', 'महात्मा गांधी जयंती', 'Hari Keputeraan Mahatma Gandhi'],
            'janmashtami' => ['Janmashtami', 'Janmashtami', 'Janmashtami', 'Janmashtami', 'Janmashtami', 'Janmashtami', 'Janmashtami', 'ジャンマーシュタミー', '잔마슈타미', '黑天诞辰', 'जन्माष्टमी', 'Janmashtami'],
            'juneteenth' => ['Juneteenth National Independence Day', 'Hari Kemerdekaan Nasional Juneteenth', 'Día Nacional de la Independencia Juneteenth', 'Journée nationale de l\'indépendance Juneteenth', 'Juneteenth Nationaler Unabhängigkeitstag', 'Dia Nacional da Independência Juneteenth', 'Juneteenth Nationale Onafhankelijkheidsdag', 'ジューンティーンス国民独立記念日', '준틴스 국가 독립기념일', '六月节全国独立日', 'जूनटींथ राष्ट्रीय स्वतंत्रता दिवस', 'Hari Kemerdekaan Kebangsaan Juneteenth'],
            'holi' => ['Holi', 'Holi', 'Holi', 'Holi', 'Holi', 'Holi', 'Holi', 'ホーリー', '홀리', '洒红节', 'होली', 'Holi'],
            'labor_thanksgiving' => ['Labor Thanksgiving Day', 'Hari Pengucapan Syukur Buruh', 'Día de Acción de Gracias Laboral', 'Journée d\'action de grâce pour le travail', 'Tag der Arbeit und des Dankes', 'Dia de Ação de Graças pelo Trabalho', 'Dag van arbeid en dankbaarheid', '勤労感謝の日', '근로감사의 날', '勤劳感谢之日', 'श्रम धन्यवाद दिवस', 'Hari Kesyukuran Pekerja'],
            'independence_movement' => ['Independence Movement Day', 'Hari Gerakan Kemerdekaan', 'Día del Movimiento de Independencia', 'Journée du mouvement d\'indépendance', 'Tag der Unabhängigkeitsbewegung', 'Dia do Movimento de Independência', 'Dag van de onafhankelijkheidsbeweging', '独立運動記念日', '삼일절', '独立运动日', 'स्वतंत्रता आंदोलन दिवस', 'Hari Gerakan Kemerdekaan'],
            'immaculate_conception' => ['Immaculate Conception', 'Hari Raya Maria Dikandung Tanpa Noda', 'Inmaculada Concepción', 'Immaculée Conception', 'Mariä Empfängnis', 'Imaculada Conceição', 'Onbevlekte Ontvangenis', '無原罪の聖母', '원죄 없이 잉태되신 성모', '圣母无染原罪节', 'निष्कलंक गर्भधारण', 'Maria Dikandung Tanpa Noda'],
        ];
    }
}
