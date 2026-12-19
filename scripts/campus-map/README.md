# 校園地圖資料

`static/map/campus.json` 由 OpenStreetMap 資料產生（© OpenStreetMap contributors，ODbL），座標單位是公尺。

```sh
cd scripts/campus-map
python3 gen_campus_svg.py osm_ntou_2026-12-19.json /tmp/campus.svg
python3 svg_to_json.py /tmp/campus.svg ../../static/map/campus.json
```

- `osm_ntou_2026-12-19.json`：Overpass 匯出的原始資料（校區 relation 5473923 周邊建築、道路、海岸）。
- `gen_campus_svg.py`：把 OSM 建築對上校方建築代碼（`OFFICIAL`、`RECODE`），切開一個 OSM 外框裡的多棟大樓（`SPLIT`），補上 OSM 沒有的外框（`TRACED`，取自國土測繪中心正射影像）。
- `svg_to_json.py`：只留下前端要畫的部分（海、道路、球場、建築外框與代碼）。

要更新建築代碼或外框，改 `gen_campus_svg.py` 後重跑上面兩行，不要直接改 `campus.json`。
