cmake_minimum_required(VERSION 3.14)
project(rtl_schematic_viewer)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_subdirectory(server)

# Note: frontend is a separate node project in /client
